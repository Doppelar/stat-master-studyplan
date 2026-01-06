import {
  users,
  subjects,
  questions,
  choices,
  answerHistory,
  userReviewMarks,
  type User,
  type InsertUser,
  type Subject,
  type InsertSubject,
  type Question,
  type InsertQuestion,
  type Choice,
  type InsertChoice,
  type AnswerHistory,
  type InsertAnswerHistory,
  type QuestionWithChoices,
  type SubjectWithStats,
  type ProgressStats,
  type UserReviewMark,
} from "@shared/schema";
import { db, pool, schemaStatus } from "./db";
import { eq, and, sql, desc, inArray } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserAdmin(id: string, isAdmin: boolean): Promise<void>;

  // Subjects (global - shared by all users)
  getAllSubjects(userId: string, isAdmin?: boolean): Promise<SubjectWithStats[]>;
  getSubject(id: string): Promise<Subject | undefined>;
  createSubject(subject: InsertSubject): Promise<Subject>;
  updateSubjectVisibility(id: string, isPublic: boolean): Promise<Subject>;
  deleteSubject(id: string): Promise<void>;

  // Questions
  getQuestionsBySubjectId(subjectId: string, category?: string, reviewLaterOnly?: boolean, userId?: string, difficulty?: number): Promise<QuestionWithChoices[]>;
  getCategoriesBySubjectId(subjectId: string): Promise<{ category: string; count: number }[]>;
  getQuestion(id: string): Promise<Question | undefined>;
  createQuestion(
    subjectId: string,
    question: InsertQuestion,
    choices: InsertChoice[]
  ): Promise<QuestionWithChoices>;
  updateQuestion(
    id: string,
    question: InsertQuestion,
    choices: InsertChoice[]
  ): Promise<QuestionWithChoices>;
  deleteQuestion(id: string): Promise<void>;

  // Answer History
  createAnswerHistory(
    userId: string,
    history: InsertAnswerHistory
  ): Promise<AnswerHistory>;
  getHistoryByUserId(
    userId: string
  ): Promise<(AnswerHistory & { question: Question & { subjectName?: string } })[]>;

  // Progress Stats
  getProgressStats(userId: string, isAdmin: boolean): Promise<ProgressStats>;

  // Practice Progress (for visual indicators)
  getPracticeProgress(userId: string, subjectId: string): Promise<{
    lastAnsweredIndex: number;
    categoryProgress: { category: string; answered: number; total: number }[];
  }>;

  // User Review Marks
  getUserReviewMarks(userId: string): Promise<string[]>;
  toggleUserReviewMark(userId: string, questionId: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUserAdmin(id: string, isAdmin: boolean): Promise<void> {
    await db.update(users).set({ isAdmin }).where(eq(users.id, id));
  }

  // Helper to get questions using raw SQL (handles missing columns)
  private async getQuestionsRaw(whereClause: string, params: any[] = []): Promise<Question[]> {
    // Build column list based on what exists
    let columns = "id, subject_id, question_text, image_url, explanation, reference_url, category, difficulty, page_number, created_at";
    if (schemaStatus.questionsHasImageUrls) columns += ", image_urls";
    if (schemaStatus.questionsHasInstruction) columns += ", instruction";
    if (schemaStatus.questionsHasQuestionNumber) columns += ", question_number";
    if (schemaStatus.questionsHasTitle) columns += ", title";
    if (schemaStatus.questionsHasChoiceLabelStyle) columns += ", choice_label_style";
    if (schemaStatus.questionsHasExplanationImageUrls) columns += ", explanation_image_urls";
    if (schemaStatus.questionsHasAnswerMode) columns += ", answer_mode";
    if (schemaStatus.questionsHasReviewLater) columns += ", review_later";

    const query = `SELECT ${columns} FROM questions ${whereClause}`;
    const result = await pool.query(query, params);
    
    return result.rows.map((row: any) => ({
      id: row.id,
      subjectId: row.subject_id,
      questionNumber: row.question_number ?? 1,
      title: row.title ?? null,
      questionText: row.question_text,
      imageUrl: row.image_url,
      imageUrls: row.image_urls ?? [],
      instruction: row.instruction ?? null,
      choiceLabelStyle: row.choice_label_style ?? "alphabet",
      answerMode: row.answer_mode ?? "single",
      reviewLater: row.review_later ?? false,
      explanation: row.explanation,
      explanationImageUrls: row.explanation_image_urls ?? [],
      referenceUrl: row.reference_url,
      category: row.category,
      difficulty: row.difficulty ?? null,
      pageNumber: row.page_number ?? null,
      createdAt: row.created_at,
    }));
  }

  // Subjects (global - shared by all users)
  async getAllSubjects(userId: string, isAdmin: boolean = false): Promise<SubjectWithStats[]> {
    // Get subjects (filter by isPublic for non-admin users)
    let query = db.select().from(subjects);
    if (!isAdmin) {
      query = query.where(eq(subjects.isPublic, true)) as typeof query;
    }
    const allSubjects = await query.orderBy(desc(subjects.createdAt));

    const result: SubjectWithStats[] = [];

    for (const subject of allSubjects) {
      // Use raw SQL to query questions (handles missing columns)
      const questionsList = await this.getQuestionsRaw(
        "WHERE subject_id = $1",
        [subject.id]
      );

      const questionIds = questionsList.map((q) => q.id);
      
      let answeredCount = 0;
      let correctCount = 0;

      // Get user-specific answer stats for this subject (count unique questions only)
      if (questionIds.length > 0) {
        const historyResult = await db
          .select({
            total: sql<number>`count(distinct ${answerHistory.questionId})`,
            correct: sql<number>`count(distinct ${answerHistory.questionId}) filter (where ${answerHistory.isCorrect} = true)`,
          })
          .from(answerHistory)
          .where(
            and(
              eq(answerHistory.userId, userId),
              inArray(answerHistory.questionId, questionIds)
            )
          );

        answeredCount = Number(historyResult[0]?.total || 0);
        correctCount = Number(historyResult[0]?.correct || 0);
      }

      result.push({
        ...subject,
        questionCount: questionsList.length,
        answeredCount,
        correctCount,
      });
    }

    return result;
  }

  async getSubject(id: string): Promise<Subject | undefined> {
    const [subject] = await db
      .select()
      .from(subjects)
      .where(eq(subjects.id, id));
    return subject || undefined;
  }

  async createSubject(subject: InsertSubject): Promise<Subject> {
    const [newSubject] = await db
      .insert(subjects)
      .values(subject)
      .returning();
    return newSubject;
  }

  async updateSubjectVisibility(id: string, isPublic: boolean): Promise<Subject> {
    const [updated] = await db
      .update(subjects)
      .set({ isPublic })
      .where(eq(subjects.id, id))
      .returning();
    return updated;
  }

  async deleteSubject(id: string): Promise<void> {
    await db.delete(subjects).where(eq(subjects.id, id));
  }

  // Questions
  async getQuestionsBySubjectId(subjectId: string, category?: string, reviewLaterOnly?: boolean, userId?: string, difficulty?: number): Promise<QuestionWithChoices[]> {
    let whereClause = "WHERE subject_id = $1";
    const params: any[] = [subjectId];
    let paramIndex = 2;
    
    if (category) {
      whereClause += ` AND category = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }
    
    if (difficulty !== undefined) {
      whereClause += ` AND difficulty = $${paramIndex}`;
      params.push(difficulty);
      paramIndex++;
    }
    
    // If reviewLaterOnly is set and we have a userId, use the user_review_marks table
    if (reviewLaterOnly && userId) {
      whereClause += ` AND id IN (SELECT question_id FROM user_review_marks WHERE user_id = $${paramIndex})`;
      params.push(userId);
      paramIndex++;
    }
    
    whereClause += " ORDER BY created_at";
    
    const questionsList = await this.getQuestionsRaw(whereClause, params);

    const result: QuestionWithChoices[] = [];

    for (const question of questionsList) {
      const choicesList = await db
        .select()
        .from(choices)
        .where(eq(choices.questionId, question.id))
        .orderBy(choices.orderIndex);

      result.push({ ...question, choices: choicesList });
    }

    return result;
  }

  async getCategoriesBySubjectId(subjectId: string): Promise<{ category: string; count: number }[]> {
    const result = await pool.query(
      `SELECT category, COUNT(*) as count 
       FROM questions 
       WHERE subject_id = $1 AND category IS NOT NULL AND category != ''
       GROUP BY category 
       ORDER BY category`,
      [subjectId]
    );
    return result.rows.map(row => ({
      category: row.category,
      count: parseInt(row.count, 10)
    }));
  }

  async getQuestion(id: string): Promise<Question | undefined> {
    const questionsList = await this.getQuestionsRaw(
      "WHERE id = $1",
      [id]
    );
    return questionsList[0] || undefined;
  }

  async createQuestion(
    subjectId: string,
    question: InsertQuestion,
    choicesData: InsertChoice[]
  ): Promise<QuestionWithChoices> {
    // Build dynamic insert query based on available columns
    const columns = ["subject_id", "question_text", "image_url", "explanation", "reference_url", "category"];
    const values: any[] = [subjectId, question.questionText, question.imageUrl, question.explanation, question.referenceUrl, question.category];
    
    if (schemaStatus.questionsHasImageUrls) {
      columns.push("image_urls");
      values.push(question.imageUrls || []);
    }
    if (schemaStatus.questionsHasInstruction) {
      columns.push("instruction");
      values.push(question.instruction);
    }
    if (schemaStatus.questionsHasQuestionNumber) {
      columns.push("question_number");
      values.push(question.questionNumber as any);
    }
    if (schemaStatus.questionsHasTitle) {
      columns.push("title");
      values.push(question.title);
    }
    if (schemaStatus.questionsHasChoiceLabelStyle) {
      columns.push("choice_label_style");
      values.push(question.choiceLabelStyle || "alphabet");
    }
    if (schemaStatus.questionsHasExplanationImageUrls) {
      columns.push("explanation_image_urls");
      values.push(question.explanationImageUrls || []);
    }
    if (schemaStatus.questionsHasAnswerMode) {
      columns.push("answer_mode");
      values.push(question.answerMode || "single");
    }
    
    if (schemaStatus.questionsHasReviewLater) {
      columns.push("review_later");
      values.push(question.reviewLater ?? false);
    }

    columns.push("difficulty");
    values.push(question.difficulty ?? null);

    columns.push("page_number");
    values.push(question.pageNumber ?? null);

    const placeholders = values.map((_, i) => `$${i + 1}`).join(", ");
    const insertQuery = `INSERT INTO questions (${columns.join(", ")}) VALUES (${placeholders}) RETURNING id`;
    const insertResult = await pool.query(insertQuery, values);
    const newQuestionId = insertResult.rows[0].id;

    // Fetch the created question using raw SQL
    const questionsList = await this.getQuestionsRaw("WHERE id = $1", [newQuestionId]);
    const newQuestion = questionsList[0];

    const insertedChoices: Choice[] = [];

    for (const choice of choicesData) {
      const [newChoice] = await db
        .insert(choices)
        .values({ ...choice, questionId: newQuestion.id })
        .returning();
      insertedChoices.push(newChoice);
    }

    return { ...newQuestion, choices: insertedChoices };
  }

  async updateQuestion(
    id: string,
    question: InsertQuestion,
    choicesData: InsertChoice[]
  ): Promise<QuestionWithChoices> {
    // Build dynamic update query based on available columns
    const setClauses = [
      "question_text = $2",
      "image_url = $3",
      "explanation = $4",
      "reference_url = $5",
      "category = $6"
    ];
    const values: any[] = [id, question.questionText, question.imageUrl, question.explanation, question.referenceUrl, question.category];
    let paramIndex = 7;

    if (schemaStatus.questionsHasImageUrls) {
      setClauses.push(`image_urls = $${paramIndex}`);
      values.push(question.imageUrls || []);
      paramIndex++;
    }
    if (schemaStatus.questionsHasInstruction) {
      setClauses.push(`instruction = $${paramIndex}`);
      values.push(question.instruction);
      paramIndex++;
    }
    if (schemaStatus.questionsHasQuestionNumber) {
      setClauses.push(`question_number = $${paramIndex}`);
      values.push(question.questionNumber);
      paramIndex++;
    }
    if (schemaStatus.questionsHasTitle) {
      setClauses.push(`title = $${paramIndex}`);
      values.push(question.title);
      paramIndex++;
    }
    if (schemaStatus.questionsHasChoiceLabelStyle) {
      setClauses.push(`choice_label_style = $${paramIndex}`);
      values.push(question.choiceLabelStyle || "alphabet");
      paramIndex++;
    }
    if (schemaStatus.questionsHasExplanationImageUrls) {
      setClauses.push(`explanation_image_urls = $${paramIndex}`);
      values.push(question.explanationImageUrls || []);
      paramIndex++;
    }
    if (schemaStatus.questionsHasAnswerMode) {
      setClauses.push(`answer_mode = $${paramIndex}`);
      values.push(question.answerMode || "single");
      paramIndex++;
    }
    
    if (schemaStatus.questionsHasReviewLater) {
      setClauses.push(`review_later = $${paramIndex}`);
      values.push(question.reviewLater ?? false);
      paramIndex++;
    }

    setClauses.push(`difficulty = $${paramIndex}`);
    values.push(question.difficulty ?? null);
    paramIndex++;

    setClauses.push(`page_number = $${paramIndex}`);
    values.push(question.pageNumber ?? null);
    paramIndex++;

    const updateQuery = `UPDATE questions SET ${setClauses.join(", ")} WHERE id = $1`;
    await pool.query(updateQuery, values);

    // Fetch the updated question using raw SQL
    const questionsList = await this.getQuestionsRaw("WHERE id = $1", [id]);
    const updatedQuestion = questionsList[0];

    // Get existing choices to preserve IDs for answer history
    const existingChoices = await db
      .select()
      .from(choices)
      .where(eq(choices.questionId, id))
      .orderBy(choices.orderIndex);

    const updatedChoices: Choice[] = [];

    // Update existing choices or insert new ones
    for (let i = 0; i < choicesData.length; i++) {
      const choiceData = choicesData[i];
      if (i < existingChoices.length) {
        // Update existing choice to preserve ID
        const [updatedChoice] = await db
          .update(choices)
          .set({
            choiceText: choiceData.choiceText,
            isCorrect: choiceData.isCorrect,
            orderIndex: choiceData.orderIndex,
            imageUrl: choiceData.imageUrl,
          })
          .where(eq(choices.id, existingChoices[i].id))
          .returning();
        updatedChoices.push(updatedChoice);
      } else {
        // Insert new choice
        const [newChoice] = await db
          .insert(choices)
          .values({ ...choiceData, questionId: id })
          .returning();
        updatedChoices.push(newChoice);
      }
    }

    // Delete extra choices if there are fewer now
    if (existingChoices.length > choicesData.length) {
      for (let i = choicesData.length; i < existingChoices.length; i++) {
        await db.delete(choices).where(eq(choices.id, existingChoices[i].id));
      }
    }

    return { ...updatedQuestion, choices: updatedChoices };
  }

  async deleteQuestion(id: string): Promise<void> {
    await db.delete(questions).where(eq(questions.id, id));
  }

  // Answer History
  async createAnswerHistory(
    userId: string,
    history: InsertAnswerHistory
  ): Promise<AnswerHistory> {
    const [newHistory] = await db
      .insert(answerHistory)
      .values({ ...history, userId })
      .returning();
    return newHistory;
  }

  async getHistoryByUserId(
    userId: string
  ): Promise<(AnswerHistory & { question: Question & { subjectName?: string } })[]> {
    const historyList = await db
      .select()
      .from(answerHistory)
      .where(eq(answerHistory.userId, userId))
      .orderBy(desc(answerHistory.answeredAt))
      .limit(100);

    const result: (AnswerHistory & { question: Question & { subjectName?: string } })[] = [];

    for (const history of historyList) {
      // Use raw SQL for questions to handle missing columns
      const questionsList = await this.getQuestionsRaw(
        "WHERE id = $1",
        [history.questionId]
      );
      const question = questionsList[0];

      if (question) {
        const [subject] = await db
          .select()
          .from(subjects)
          .where(eq(subjects.id, question.subjectId));

        result.push({
          ...history,
          question: { ...question, subjectName: subject?.name },
        });
      }
    }

    return result;
  }

  // Progress Stats
  async getProgressStats(userId: string, isAdmin: boolean = false): Promise<ProgressStats> {
    // Get subjects (filter by isPublic for non-admin users)
    const allSubjects = isAdmin
      ? await db.select().from(subjects)
      : await db.select().from(subjects).where(eq(subjects.isPublic, true));

    let totalQuestions = 0;
    const allQuestionIds: string[] = [];
    const subjectStats: ProgressStats["subjectStats"] = [];

    for (const subject of allSubjects) {
      // Use raw SQL for questions to handle missing columns
      const questionsList = await this.getQuestionsRaw(
        "WHERE subject_id = $1",
        [subject.id]
      );

      const subjectQuestionIds = questionsList.map((q) => q.id);
      totalQuestions += questionsList.length;
      allQuestionIds.push(...subjectQuestionIds);

      // Get user-specific stats for this subject
      let subjectAnswered = 0;
      let subjectCorrect = 0;

      if (subjectQuestionIds.length > 0) {
        const subjectHistoryResult = await db
          .select({
            total: sql<number>`count(distinct ${answerHistory.questionId})`,
            correct: sql<number>`count(distinct ${answerHistory.questionId}) filter (where ${answerHistory.isCorrect} = true)`,
          })
          .from(answerHistory)
          .where(
            and(
              eq(answerHistory.userId, userId),
              inArray(answerHistory.questionId, subjectQuestionIds)
            )
          );

        subjectAnswered = Number(subjectHistoryResult[0]?.total || 0);
        subjectCorrect = Number(subjectHistoryResult[0]?.correct || 0);
      }

      subjectStats.push({
        subjectId: subject.id,
        subjectName: subject.name,
        totalQuestions: questionsList.length,
        totalAnswered: subjectAnswered,
        totalCorrect: subjectCorrect,
        accuracy: subjectAnswered > 0 ? (subjectCorrect / subjectAnswered) * 100 : 0,
      });
    }

    // Get answer history stats
    let totalAnswered = 0;
    let totalCorrect = 0;

    if (allQuestionIds.length > 0) {
      const historyResult = await db
        .select({
          total: sql<number>`count(distinct ${answerHistory.questionId})`,
          correct: sql<number>`count(distinct ${answerHistory.questionId}) filter (where ${answerHistory.isCorrect} = true)`,
        })
        .from(answerHistory)
        .where(eq(answerHistory.userId, userId));

      totalAnswered = Number(historyResult[0]?.total || 0);
      totalCorrect = Number(historyResult[0]?.correct || 0);
    }

    // Get category stats using raw SQL to handle missing columns (count unique questions)
    const categoryStatsMap = new Map<
      string,
      { questions: Set<string>; correctQuestions: Set<string> }
    >();

    // Use raw SQL for the join to only select columns that exist
    const categoryQuery = isAdmin
      ? `
        SELECT ah.question_id, ah.is_correct, q.category
        FROM answer_history ah
        INNER JOIN questions q ON ah.question_id = q.id
        WHERE ah.user_id = $1
      `
      : `
        SELECT ah.question_id, ah.is_correct, q.category
        FROM answer_history ah
        INNER JOIN questions q ON ah.question_id = q.id
        INNER JOIN subjects s ON q.subject_id = s.id
        WHERE ah.user_id = $1 AND s.is_public = true
      `;
    const categoryResult = await pool.query(categoryQuery, [userId]);

    for (const item of categoryResult.rows) {
      const category = item.category || "未分類";
      const existing = categoryStatsMap.get(category) || { questions: new Set<string>(), correctQuestions: new Set<string>() };
      existing.questions.add(item.question_id);
      if (item.is_correct) {
        existing.correctQuestions.add(item.question_id);
      }
      categoryStatsMap.set(category, existing);
    }

    const categoryStats = Array.from(categoryStatsMap.entries()).map(
      ([category, stats]) => ({
        category,
        total: stats.questions.size,
        correct: stats.correctQuestions.size,
        accuracy: stats.questions.size > 0 ? (stats.correctQuestions.size / stats.questions.size) * 100 : 0,
      })
    );

    // Get recent history
    const recentHistory = await this.getHistoryByUserId(userId);

    // Get overcome questions count (user-specific review marks)
    let overcomeQuestionsCount = 0;
    const overcomeQuery = isAdmin
      ? `SELECT COUNT(*) as count FROM user_review_marks WHERE user_id = $1`
      : `
        SELECT COUNT(*) as count
        FROM user_review_marks urm
        INNER JOIN questions q ON urm.question_id = q.id
        INNER JOIN subjects s ON q.subject_id = s.id
        WHERE urm.user_id = $1 AND s.is_public = true
      `;
    const overcomeResult = await pool.query(overcomeQuery, [userId]);
    overcomeQuestionsCount = Number(overcomeResult.rows[0]?.count || 0);

    // Get review marks by category
    const reviewMarksByCategoryQuery = isAdmin
      ? `
        SELECT s.name as subject_name, COALESCE(q.category, '未分類') as category, COUNT(*) as count
        FROM user_review_marks urm
        INNER JOIN questions q ON urm.question_id = q.id
        INNER JOIN subjects s ON q.subject_id = s.id
        WHERE urm.user_id = $1
        GROUP BY s.name, COALESCE(q.category, '未分類')
        ORDER BY s.name, category
      `
      : `
        SELECT s.name as subject_name, COALESCE(q.category, '未分類') as category, COUNT(*) as count
        FROM user_review_marks urm
        INNER JOIN questions q ON urm.question_id = q.id
        INNER JOIN subjects s ON q.subject_id = s.id
        WHERE urm.user_id = $1 AND s.is_public = true
        GROUP BY s.name, COALESCE(q.category, '未分類')
        ORDER BY s.name, category
      `;
    const reviewMarksByCategoryResult = await pool.query(reviewMarksByCategoryQuery, [userId]);
    const reviewMarksByCategory = reviewMarksByCategoryResult.rows.map(row => ({
      subjectName: row.subject_name,
      category: row.category,
      count: Number(row.count),
    }));

    return {
      totalQuestions,
      totalAnswered,
      totalCorrect,
      accuracyRate: totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0,
      overcomeQuestionsCount,
      subjectStats,
      categoryStats,
      reviewMarksByCategory,
      recentHistory: recentHistory.slice(0, 20),
    };
  }

  // Practice Progress (for visual indicators)
  async getPracticeProgress(userId: string, subjectId: string): Promise<{
    lastAnsweredIndex: number;
    categoryProgress: { category: string; answered: number; total: number }[];
  }> {
    // Get all questions for the subject ordered by question_number
    const questionsResult = await pool.query(
      `SELECT id, category, question_number FROM questions WHERE subject_id = $1 ORDER BY question_number ASC`,
      [subjectId]
    );
    const allQuestions = questionsResult.rows;

    if (allQuestions.length === 0) {
      return { lastAnsweredIndex: -1, categoryProgress: [] };
    }

    // Get answered question IDs for this user and subject
    const answeredResult = await pool.query(
      `SELECT DISTINCT ah.question_id 
       FROM answer_history ah
       INNER JOIN questions q ON ah.question_id = q.id
       WHERE ah.user_id = $1 AND q.subject_id = $2`,
      [userId, subjectId]
    );
    const answeredQuestionIds = new Set(answeredResult.rows.map(r => r.question_id));

    // Find the last answered question index (for "全問" mode)
    let lastAnsweredIndex = -1;
    for (let i = allQuestions.length - 1; i >= 0; i--) {
      if (answeredQuestionIds.has(allQuestions[i].id)) {
        lastAnsweredIndex = i;
        break;
      }
    }

    // Calculate category progress
    const categoryMap = new Map<string, { answered: number; total: number }>();
    for (const q of allQuestions) {
      const cat = q.category || "未分類";
      const existing = categoryMap.get(cat) || { answered: 0, total: 0 };
      existing.total++;
      if (answeredQuestionIds.has(q.id)) {
        existing.answered++;
      }
      categoryMap.set(cat, existing);
    }

    const categoryProgress = Array.from(categoryMap.entries()).map(([category, stats]) => ({
      category,
      answered: stats.answered,
      total: stats.total,
    }));

    return { lastAnsweredIndex, categoryProgress };
  }

  // User Review Marks
  async getUserReviewMarks(userId: string): Promise<string[]> {
    const result = await pool.query(
      `SELECT question_id FROM user_review_marks WHERE user_id = $1`,
      [userId]
    );
    return result.rows.map(row => row.question_id);
  }

  async toggleUserReviewMark(userId: string, questionId: string): Promise<boolean> {
    // Check if mark exists
    const existing = await pool.query(
      `SELECT id FROM user_review_marks WHERE user_id = $1 AND question_id = $2`,
      [userId, questionId]
    );

    if (existing.rows.length > 0) {
      // Remove the mark
      await pool.query(
        `DELETE FROM user_review_marks WHERE user_id = $1 AND question_id = $2`,
        [userId, questionId]
      );
      return false; // Mark removed
    } else {
      // Add the mark
      await pool.query(
        `INSERT INTO user_review_marks (user_id, question_id) VALUES ($1, $2)`,
        [userId, questionId]
      );
      return true; // Mark added
    }
  }
}

export const storage = new DatabaseStorage();
