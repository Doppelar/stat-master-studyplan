import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import cors from "cors";
import { pool, checkSchemaStatus, schemaStatus } from "./db";
import { storage } from "./storage";
import {
  insertUserSchema,
  loginSchema,
  insertSubjectSchema,
  insertQuestionSchema,
  insertChoiceSchema,
} from "@shared/schema";
import { z } from "zod";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(
  supplied: string,
  stored: string
): Promise<boolean> {
  const [hashedPassword, salt] = stored.split(".");
  const hashedPasswordBuf = Buffer.from(hashedPassword, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedPasswordBuf, suppliedBuf);
}

declare module "express-session" {
  interface SessionData {
    userId: string;
  }
}

const PgStore = connectPgSimple(session);

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "認証が必要です" });
  }
  next();
}

const ADMIN_EMAIL = "ya.norimichi@gmail.com";

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "認証が必要です" });
  }
  const user = await storage.getUser(req.session.userId);
  if (!user || !user.isAdmin) {
    return res.status(403).json({ message: "管理者権限が必要です" });
  }
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const isProduction = process.env.NODE_ENV === "production";
  
  // Check schema status on startup
  await checkSchemaStatus();
  
  // CORS middleware for production (cross-origin cookie support)
  if (isProduction) {
    app.use(cors({
      origin: true, // Allows the requesting origin
      credentials: true, // Allow cookies to be sent
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }));
  }

  // Session middleware
  app.use(
    session({
      name: "quiz.sid",
      secret: process.env.SESSION_SECRET || "quiz-master-secret-key",
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
        secure: isProduction, // Must be true in production for SameSite=None
        httpOnly: true,
        sameSite: isProduction ? "none" : "lax", // "none" required for cross-site cookies
        path: "/",
      },
      store: new PgStore({
        pool: pool,
        tableName: "session",
        createTableIfMissing: true,
      }),
      proxy: true, // Trust first proxy
    })
  );

  // Object storage routes for image uploads (protected by auth)
  registerObjectStorageRoutes(app, requireAuth);

  // Health check endpoint for production diagnostics
  app.get("/api/health", async (req, res) => {
    try {
      // Test database connection
      const result = await pool.query("SELECT NOW() as now, current_database() as db");
      
      // Test subjects table exists
      const tableCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'subjects' LIMIT 5
      `);
      
      // Test questions table has instruction column
      const instructionCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'instruction'
      `);

      // Check for other missing columns
      const questionNumberCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'question_number'
      `);
      const titleCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'title'
      `);
      
      res.json({
        status: "ok",
        timestamp: result.rows[0]?.now,
        database: result.rows[0]?.db,
        subjectsColumns: tableCheck.rows.map((r: any) => r.column_name),
        hasInstructionColumn: instructionCheck.rows.length > 0,
        hasQuestionNumberColumn: questionNumberCheck.rows.length > 0,
        hasTitleColumn: titleCheck.rows.length > 0,
        env: process.env.NODE_ENV
      });
    } catch (error: any) {
      console.error("[HEALTH] Database connection error:", error);
      res.status(500).json({
        status: "error",
        error: error?.message,
        env: process.env.NODE_ENV
      });
    }
  });

  // Migration endpoint to add missing columns
  // Protected by secret token since session may not work before migration
  app.post("/api/migrate", async (req, res) => {
    try {
      // Verify migration token from request body
      const { migrationToken } = req.body || {};
      const expectedToken = process.env.SESSION_SECRET;
      
      if (!migrationToken || migrationToken !== expectedToken) {
        return res.status(403).json({ 
          message: "Invalid or missing migrationToken",
          hint: "POST with body: { migrationToken: '<SESSION_SECRET value>' }"
        });
      }

      const migrations: string[] = [];

      // Check and add instruction column
      const instructionCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'instruction'
      `);
      if (instructionCheck.rows.length === 0) {
        await pool.query(`ALTER TABLE questions ADD COLUMN instruction text`);
        migrations.push("Added instruction column");
      }

      // Check and add question_number column
      const questionNumberCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'question_number'
      `);
      if (questionNumberCheck.rows.length === 0) {
        await pool.query(`ALTER TABLE questions ADD COLUMN question_number integer DEFAULT 1`);
        migrations.push("Added question_number column");
      }

      // Check and add title column
      const titleCheck = await pool.query(`
        SELECT column_name FROM information_schema.columns 
        WHERE table_name = 'questions' AND column_name = 'title'
      `);
      if (titleCheck.rows.length === 0) {
        await pool.query(`ALTER TABLE questions ADD COLUMN title text`);
        migrations.push("Added title column");
      }

      res.json({
        status: "ok",
        migrations: migrations.length > 0 ? migrations : ["No migrations needed"],
        env: process.env.NODE_ENV
      });
    } catch (error: any) {
      console.error("[MIGRATE] Error:", error);
      res.status(500).json({
        status: "error",
        error: error?.message
      });
    }
  });

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);
      const { registrationCode } = req.body;

      const expectedCode = process.env.REGISTRATION_CODE;
      if (!expectedCode || registrationCode !== expectedCode) {
        return res.status(403).json({ message: "登録コードが正しくありません" });
      }

      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(400).json({ message: "このメールアドレスは既に登録されています" });
      }

      const hashedPassword = await hashPassword(data.password);
      const user = await storage.createUser({
        ...data,
        password: hashedPassword,
      });

      // Regenerate session to prevent session fixation attacks
      req.session.regenerate((regenerateErr) => {
        if (regenerateErr) {
          console.error("[REGISTER] Session regenerate error:", regenerateErr);
          return res.status(500).json({ message: "セッションの作成に失敗しました" });
        }
        
        req.session.userId = user.id;
        
        // Ensure session is saved before responding
        req.session.save((saveErr) => {
          if (saveErr) {
            console.error("[REGISTER] Session save error:", saveErr);
            return res.status(500).json({ message: "セッションの保存に失敗しました" });
          }
          console.log("[REGISTER] Success for:", user.email, "SessionID:", req.sessionID);
          res.json({ user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin } });
        });
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Registration error:", error);
      res.status(500).json({ message: "登録に失敗しました" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      console.log("[LOGIN] Attempt from:", req.body.email);
      console.log("[LOGIN] Headers:", JSON.stringify({
        origin: req.headers.origin,
        cookie: req.headers.cookie ? "present" : "absent",
        "user-agent": req.headers["user-agent"]?.substring(0, 50)
      }));
      
      const data = loginSchema.parse(req.body);

      const user = await storage.getUserByEmail(data.email);
      if (!user) {
        console.log("[LOGIN] Failed: User not found for email:", data.email);
        return res.status(401).json({ 
          message: "メールアドレスまたはパスワードが正しくありません",
          error: "INVALID_CREDENTIALS"
        });
      }

      const passwordMatch = await comparePasswords(data.password, user.password);
      if (!passwordMatch) {
        console.log("[LOGIN] Failed: Password mismatch for:", data.email);
        return res.status(401).json({ 
          message: "メールアドレスまたはパスワードが正しくありません",
          error: "INVALID_CREDENTIALS"
        });
      }

      // Regenerate session to prevent session fixation attacks
      req.session.regenerate((regenerateErr) => {
        if (regenerateErr) {
          console.error("[LOGIN] Session regenerate error:", regenerateErr);
          return res.status(500).json({ 
            message: "セッションの作成に失敗しました",
            error: "SESSION_REGENERATE_FAILED"
          });
        }
        
        req.session.userId = user.id;
        
        // Ensure session is saved before responding
        req.session.save((saveErr) => {
          if (saveErr) {
            console.error("[LOGIN] Session save error:", saveErr);
            return res.status(500).json({ 
              message: "セッションの保存に失敗しました",
              error: "SESSION_SAVE_FAILED"
            });
          }
          
          console.log("[LOGIN] Success for:", user.email, "SessionID:", req.sessionID);
          res.json({ user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin } });
        });
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        console.log("[LOGIN] Failed: Validation error:", error.errors);
        return res.status(400).json({ 
          message: error.errors[0].message,
          error: "VALIDATION_ERROR"
        });
      }
      console.error("[LOGIN] Unexpected error:", error);
      res.status(500).json({ 
        message: "ログインに失敗しました",
        error: "INTERNAL_ERROR"
      });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    console.log("[AUTH/ME] Check - SessionID:", req.sessionID, "UserId:", req.session.userId);
    console.log("[AUTH/ME] Cookie header:", req.headers.cookie ? "present" : "absent");
    
    if (!req.session.userId) {
      console.log("[AUTH/ME] No userId in session");
      return res.status(401).json({ 
        message: "認証が必要です",
        error: "NO_SESSION"
      });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      console.log("[AUTH/ME] User not found for id:", req.session.userId);
      return res.status(401).json({ 
        message: "ユーザーが見つかりません",
        error: "USER_NOT_FOUND"
      });
    }

    console.log("[AUTH/ME] Success for:", user.email);
    res.json({ user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin } });
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "ログアウトに失敗しました" });
      }
      res.json({ message: "ログアウトしました" });
    });
  });

  // Admin seed endpoint - creates admin user if not exists (one-time use)
  // Requires ADMIN_SEED_KEY environment variable for security
  app.post("/api/admin/seed", async (req, res) => {
    try {
      const { seedKey, password } = req.body;
      
      // Require seed key from environment variable or use a secure default
      const expectedSeedKey = process.env.ADMIN_SEED_KEY || process.env.SESSION_SECRET;
      if (!expectedSeedKey || seedKey !== expectedSeedKey) {
        console.log("[SEED] Invalid seed key attempt");
        return res.status(403).json({ message: "Invalid seed key" });
      }

      if (!password || password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters" });
      }

      const adminEmail = ADMIN_EMAIL;
      const adminName = "管理者";

      // Check if admin already exists
      const existingAdmin = await storage.getUserByEmail(adminEmail);
      if (existingAdmin) {
        // Update to make sure isAdmin is true
        if (!existingAdmin.isAdmin) {
          await storage.updateUserAdmin(existingAdmin.id, true);
          return res.json({ 
            message: "既存ユーザーを管理者に昇格しました",
            email: adminEmail 
          });
        }
        return res.json({ 
          message: "管理者は既に存在します",
          email: adminEmail 
        });
      }

      // Create admin user with provided password
      const hashedPassword = await hashPassword(password);
      const admin = await storage.createUser({
        email: adminEmail,
        password: hashedPassword,
        name: adminName,
      });
      
      // Set as admin
      await storage.updateUserAdmin(admin.id, true);

      console.log("[SEED] Admin user created:", adminEmail);
      res.json({ 
        message: "管理者ユーザーを作成しました",
        email: adminEmail
      });
    } catch (error) {
      console.error("[SEED] Error:", error);
      res.status(500).json({ message: "管理者の作成に失敗しました" });
    }
  });

  // Subjects routes (global - shared by all users, admin-only for create/edit/delete)
  app.get("/api/subjects", requireAuth, async (req, res) => {
    try {
      console.log("[GET /api/subjects] userId:", req.session.userId);
      const user = await storage.getUser(req.session.userId!);
      const isAdmin = user?.isAdmin || false;
      const subjects = await storage.getAllSubjects(req.session.userId!, isAdmin);
      res.json(subjects);
    } catch (error: any) {
      console.error("[GET /api/subjects] Error:", error);
      console.error("[GET /api/subjects] Message:", error?.message);
      console.error("[GET /api/subjects] Stack:", error?.stack);
      res.status(500).json({ 
        message: "教科の取得に失敗しました", 
        error: error?.message || "Unknown error" 
      });
    }
  });

  app.get("/api/subjects/:id", requireAuth, async (req, res) => {
    try {
      const subject = await storage.getSubject(req.params.id);
      if (!subject) {
        return res.status(404).json({ message: "教科が見つかりません" });
      }
      res.json(subject);
    } catch (error) {
      console.error("Get subject error:", error);
      res.status(500).json({ message: "教科の取得に失敗しました" });
    }
  });

  app.post("/api/subjects", requireAdmin, async (req, res) => {
    try {
      const data = insertSubjectSchema.parse(req.body);
      const subject = await storage.createSubject(data);
      res.json(subject);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Create subject error:", error);
      res.status(500).json({ message: "教科の作成に失敗しました" });
    }
  });

  app.delete("/api/subjects/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteSubject(req.params.id);
      res.json({ message: "教科を削除しました" });
    } catch (error) {
      console.error("Delete subject error:", error);
      res.status(500).json({ message: "教科の削除に失敗しました" });
    }
  });

  // Toggle subject visibility (admin only)
  app.patch("/api/subjects/:id/visibility", requireAdmin, async (req, res) => {
    try {
      const { isPublic } = req.body;
      if (typeof isPublic !== "boolean") {
        return res.status(400).json({ message: "isPublic は boolean で指定してください" });
      }
      const subject = await storage.updateSubjectVisibility(req.params.id, isPublic);
      res.json(subject);
    } catch (error) {
      console.error("Update subject visibility error:", error);
      res.status(500).json({ message: "公開設定の更新に失敗しました" });
    }
  });

  app.post("/api/subjects/:id/copy", requireAdmin, async (req, res) => {
    try {
      const sourceId = req.params.id;
      const { name, description } = req.body;
      
      if (!name || typeof name !== "string" || name.trim() === "") {
        return res.status(400).json({ message: "教科名は必須です" });
      }

      const sourceSubject = await storage.getSubject(sourceId);
      if (!sourceSubject) {
        return res.status(404).json({ message: "コピー元の教科が見つかりません" });
      }

      const newSubject = await storage.createSubject({
        name: name.trim(),
        description: description || sourceSubject.description,
        isPublic: true,
      });

      const sourceQuestions = await storage.getQuestionsBySubjectId(sourceId);

      for (const question of sourceQuestions) {
        const questionData = {
          questionText: question.questionText,
          imageUrl: question.imageUrl ?? undefined,
          imageUrls: question.imageUrls || [],
          explanation: question.explanation ?? undefined,
          explanationImageUrls: (question as any).explanationImageUrls || [],
          referenceUrl: question.referenceUrl ?? undefined,
          category: question.category ?? undefined,
          instruction: question.instruction ?? undefined,
          questionNumber: question.questionNumber ?? undefined,
          title: question.title ?? undefined,
          choiceLabelStyle: (question.choiceLabelStyle as "alphabet" | "circleNumber" | "number" | "katakana") || "alphabet",
          answerMode: ((question as any).answerMode as "single" | "multiple") || "single",
          reviewLater: (question as any).reviewLater ?? false,
        };

        const choicesData = question.choices.map((c, idx) => ({
          choiceText: c.choiceText,
          imageUrl: (c as any).imageUrl || undefined,
          isCorrect: c.isCorrect,
          orderIndex: c.orderIndex ?? idx,
        }));

        await storage.createQuestion(newSubject.id, questionData, choicesData);
      }

      res.json({ 
        subject: newSubject,
        copiedQuestionCount: sourceQuestions.length,
        message: `${sourceQuestions.length}問をコピーしました` 
      });
    } catch (error) {
      console.error("Copy subject error:", error);
      res.status(500).json({ message: "教科のコピーに失敗しました" });
    }
  });

  // Questions routes (admin-only for create/edit/delete)
  app.get("/api/subjects/:id/questions", requireAuth, async (req, res) => {
    try {
      const category = req.query.category as string | undefined;
      const difficulty = req.query.difficulty ? parseInt(req.query.difficulty as string) : undefined;
      const reviewLaterOnly = req.query.reviewLater === "true";
      const userId = req.session.userId;
      const questions = await storage.getQuestionsBySubjectId(req.params.id, category, reviewLaterOnly, userId, difficulty);
      res.json(questions);
    } catch (error) {
      console.error("Get questions error:", error);
      res.status(500).json({ message: "問題の取得に失敗しました" });
    }
  });

  app.get("/api/subjects/:id/categories", requireAuth, async (req, res) => {
    try {
      const categories = await storage.getCategoriesBySubjectId(req.params.id);
      res.json(categories);
    } catch (error) {
      console.error("Get categories error:", error);
      res.status(500).json({ message: "分野の取得に失敗しました" });
    }
  });

  app.get("/api/subjects/:id/practice-progress", requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const progress = await storage.getPracticeProgress(userId, req.params.id);
      res.json(progress);
    } catch (error) {
      console.error("Get practice progress error:", error);
      res.status(500).json({ message: "進捗の取得に失敗しました" });
    }
  });

  app.post("/api/subjects/:id/questions", requireAdmin, async (req, res) => {
    try {
      const questionData = insertQuestionSchema.parse(req.body);
      const choicesData = z
        .array(insertChoiceSchema)
        .min(2, "選択肢は2つ以上必要です")
        .parse(req.body.choices);

      const question = await storage.createQuestion(
        req.params.id,
        questionData,
        choicesData
      );
      res.json(question);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Create question error:", error);
      res.status(500).json({ message: "問題の作成に失敗しました" });
    }
  });

  app.put("/api/questions/:id", requireAdmin, async (req, res) => {
    try {
      const questionData = insertQuestionSchema.parse(req.body);
      const choicesData = z
        .array(insertChoiceSchema)
        .min(2, "選択肢は2つ以上必要です")
        .parse(req.body.choices);

      const question = await storage.updateQuestion(
        req.params.id,
        questionData,
        choicesData
      );
      res.json(question);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Update question error:", error);
      res.status(500).json({ message: "問題の更新に失敗しました" });
    }
  });

  app.delete("/api/questions/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteQuestion(req.params.id);
      res.json({ message: "問題を削除しました" });
    } catch (error) {
      console.error("Delete question error:", error);
      res.status(500).json({ message: "問題の削除に失敗しました" });
    }
  });

  // Answer history routes
  app.post("/api/answers", requireAuth, async (req, res) => {
    try {
      const { questionId, selectedChoiceId, selectedChoiceIds, isCorrect } = req.body;
      const choiceIds = selectedChoiceIds || (selectedChoiceId ? [selectedChoiceId] : []);
      const history = await storage.createAnswerHistory(req.session.userId!, {
        questionId,
        selectedChoiceId: choiceIds[0] || "",
        selectedChoiceIds: choiceIds,
        isCorrect,
      });
      res.json(history);
    } catch (error) {
      console.error("Create answer error:", error);
      res.status(500).json({ message: "回答の記録に失敗しました" });
    }
  });

  app.get("/api/history", requireAuth, async (req, res) => {
    try {
      const history = await storage.getHistoryByUserId(req.session.userId!);
      res.json(history);
    } catch (error) {
      console.error("Get history error:", error);
      res.status(500).json({ message: "履歴の取得に失敗しました" });
    }
  });

  // Progress stats route
  app.get("/api/progress/stats", requireAuth, async (req, res) => {
    try {
      console.log("[GET /api/progress/stats] userId:", req.session.userId);
      const user = await storage.getUser(req.session.userId!);
      const isAdmin = user?.isAdmin || false;
      const stats = await storage.getProgressStats(req.session.userId!, isAdmin);
      res.json(stats);
    } catch (error: any) {
      console.error("[GET /api/progress/stats] Error:", error);
      console.error("[GET /api/progress/stats] Message:", error?.message);
      console.error("[GET /api/progress/stats] Stack:", error?.stack);
      res.status(500).json({ 
        message: "進捗情報の取得に失敗しました",
        error: error?.message || "Unknown error"
      });
    }
  });

  // User review marks routes
  app.get("/api/review-marks", requireAuth, async (req, res) => {
    try {
      const marks = await storage.getUserReviewMarks(req.session.userId!);
      res.json(marks);
    } catch (error) {
      console.error("Get review marks error:", error);
      res.status(500).json({ message: "復習マークの取得に失敗しました" });
    }
  });

  app.post("/api/review-marks/:questionId", requireAuth, async (req, res) => {
    try {
      const isMarked = await storage.toggleUserReviewMark(
        req.session.userId!,
        req.params.questionId
      );
      res.json({ isMarked });
    } catch (error) {
      console.error("Toggle review mark error:", error);
      res.status(500).json({ message: "復習マークの更新に失敗しました" });
    }
  });

  return httpServer;
}
