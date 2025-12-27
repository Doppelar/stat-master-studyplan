import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db";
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
  // Session middleware
  app.use(
    session({
      name: "quiz.sid",
      secret: process.env.SESSION_SECRET || "quiz-master-secret-key",
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
        secure: process.env.NODE_ENV === "production",
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
      store: new PgStore({
        pool: pool,
        tableName: "session",
        createTableIfMissing: true,
      }),
      proxy: true,
    })
  );

  // Object storage routes for image uploads (protected by auth)
  registerObjectStorageRoutes(app, requireAuth);

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);

      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(400).json({ message: "このメールアドレスは既に登録されています" });
      }

      const hashedPassword = await hashPassword(data.password);
      const user = await storage.createUser({
        ...data,
        password: hashedPassword,
      });

      req.session.userId = user.id;
      
      // Ensure session is saved before responding
      req.session.save((err) => {
        if (err) {
          console.error("Session save error:", err);
          return res.status(500).json({ message: "セッションの保存に失敗しました" });
        }
        res.json({ user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin } });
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
      const data = loginSchema.parse(req.body);

      const user = await storage.getUserByEmail(data.email);
      if (!user) {
        return res.status(401).json({ message: "メールアドレスまたはパスワードが正しくありません" });
      }

      const passwordMatch = await comparePasswords(data.password, user.password);
      if (!passwordMatch) {
        return res.status(401).json({ message: "メールアドレスまたはパスワードが正しくありません" });
      }

      req.session.userId = user.id;
      
      // Ensure session is saved before responding
      req.session.save((err) => {
        if (err) {
          console.error("Session save error:", err);
          return res.status(500).json({ message: "セッションの保存に失敗しました" });
        }
        res.json({ user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin } });
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Login error:", error);
      res.status(500).json({ message: "ログインに失敗しました" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "認証が必要です" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ message: "ユーザーが見つかりません" });
    }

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

  // Subjects routes (global - shared by all users, admin-only for create/edit/delete)
  app.get("/api/subjects", requireAuth, async (req, res) => {
    try {
      const subjects = await storage.getAllSubjects(req.session.userId!);
      res.json(subjects);
    } catch (error) {
      console.error("Get subjects error:", error);
      res.status(500).json({ message: "教科の取得に失敗しました" });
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

  // Questions routes (admin-only for create/edit/delete)
  app.get("/api/subjects/:id/questions", requireAuth, async (req, res) => {
    try {
      const questions = await storage.getQuestionsBySubjectId(req.params.id);
      res.json(questions);
    } catch (error) {
      console.error("Get questions error:", error);
      res.status(500).json({ message: "問題の取得に失敗しました" });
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
      const { questionId, selectedChoiceId, isCorrect } = req.body;
      const history = await storage.createAnswerHistory(req.session.userId!, {
        questionId,
        selectedChoiceId,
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
      const stats = await storage.getProgressStats(req.session.userId!);
      res.json(stats);
    } catch (error) {
      console.error("Get progress stats error:", error);
      res.status(500).json({ message: "進捗情報の取得に失敗しました" });
    }
  });

  return httpServer;
}
