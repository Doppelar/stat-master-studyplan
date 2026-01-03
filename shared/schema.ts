import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table - email/password authentication
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
});

export const usersRelations = relations(users, ({ many }) => ({
  answerHistory: many(answerHistory),
}));

// Subjects table - global, shared by all users
export const subjects = pgTable("subjects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const subjectsRelations = relations(subjects, ({ many }) => ({
  questions: many(questions),
}));

// Choice label styles
export const CHOICE_LABEL_STYLES = {
  alphabet: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
  circleNumber: ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"],
  number: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  katakana: ["ア", "イ", "ウ", "エ", "オ", "カ", "キ", "ク", "ケ", "コ"],
} as const;

export type ChoiceLabelStyle = keyof typeof CHOICE_LABEL_STYLES;

// Answer mode types (single or multiple correct answers)
export const ANSWER_MODES = {
  single: "single",
  multiple: "multiple",
} as const;

export type AnswerMode = keyof typeof ANSWER_MODES;

// Difficulty levels
export const DIFFICULTY_LEVELS = {
  1: "易",
  2: "やや易",
  3: "普通",
  4: "やや難",
  5: "難",
} as const;

export type DifficultyLevel = keyof typeof DIFFICULTY_LEVELS;

// Questions table
export const questions = pgTable("questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  subjectId: varchar("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
  questionNumber: integer("question_number").default(1),
  title: text("title"),
  questionText: text("question_text").notNull(),
  imageUrl: text("image_url"),
  imageUrls: text("image_urls").array().default(sql`ARRAY[]::text[]`),
  instruction: text("instruction"),
  choiceLabelStyle: text("choice_label_style").default("alphabet"),
  answerMode: text("answer_mode").default("single"),
  reviewLater: boolean("review_later").default(false),
  explanation: text("explanation"),
  explanationImageUrls: text("explanation_image_urls").array().default(sql`ARRAY[]::text[]`),
  referenceUrl: text("reference_url"),
  category: text("category"),
  difficulty: integer("difficulty"),
  pageNumber: integer("page_number"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const questionsRelations = relations(questions, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [questions.subjectId],
    references: [subjects.id],
  }),
  choices: many(choices),
  answerHistory: many(answerHistory),
}));

// Choices table
export const choices = pgTable("choices", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  questionId: varchar("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  choiceText: text("choice_text").notNull().default(""),
  imageUrl: text("image_url"),
  isCorrect: boolean("is_correct").notNull().default(false),
  orderIndex: integer("order_index").notNull().default(0),
});

export const choicesRelations = relations(choices, ({ one }) => ({
  question: one(questions, {
    fields: [choices.questionId],
    references: [questions.id],
  }),
}));

// Answer History table
export const answerHistory = pgTable("answer_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  questionId: varchar("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  selectedChoiceId: varchar("selected_choice_id").notNull().references(() => choices.id, { onDelete: "cascade" }),
  selectedChoiceIds: text("selected_choice_ids").array().default(sql`ARRAY[]::text[]`),
  isCorrect: boolean("is_correct").notNull(),
  answeredAt: timestamp("answered_at").defaultNow().notNull(),
});

export const answerHistoryRelations = relations(answerHistory, ({ one }) => ({
  user: one(users, {
    fields: [answerHistory.userId],
    references: [users.id],
  }),
  question: one(questions, {
    fields: [answerHistory.questionId],
    references: [questions.id],
  }),
  selectedChoice: one(choices, {
    fields: [answerHistory.selectedChoiceId],
    references: [choices.id],
  }),
}));

// User Review Marks table - per-user "後で復習" marks
export const userReviewMarks = pgTable("user_review_marks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  questionId: varchar("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const userReviewMarksRelations = relations(userReviewMarks, ({ one }) => ({
  user: one(users, {
    fields: [userReviewMarks.userId],
    references: [users.id],
  }),
  question: one(questions, {
    fields: [userReviewMarks.questionId],
    references: [questions.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  email: true,
  password: true,
  name: true,
}).extend({
  email: z.string().email("有効なメールアドレスを入力してください"),
  password: z.string().min(6, "パスワードは6文字以上で入力してください"),
  name: z.string().min(1, "名前を入力してください"),
});

export const insertSubjectSchema = createInsertSchema(subjects).pick({
  name: true,
  description: true,
  isPublic: true,
}).extend({
  name: z.string().min(1, "教科名を入力してください"),
  description: z.string().optional(),
  isPublic: z.boolean().default(true),
});

export const insertQuestionSchema = createInsertSchema(questions).pick({
  questionNumber: true,
  title: true,
  questionText: true,
  imageUrl: true,
  imageUrls: true,
  instruction: true,
  choiceLabelStyle: true,
  answerMode: true,
  reviewLater: true,
  explanation: true,
  explanationImageUrls: true,
  referenceUrl: true,
  category: true,
  difficulty: true,
  pageNumber: true,
}).extend({
  questionNumber: z.number().min(1, "問題番号は1以上で入力してください").optional(),
  title: z.string().optional(),
  questionText: z.string().min(1, "問題文を入力してください"),
  imageUrl: z.string().optional(),
  imageUrls: z.array(z.string()).default([]),
  instruction: z.string().optional(),
  choiceLabelStyle: z.enum(["alphabet", "circleNumber", "number", "katakana"]).default("alphabet"),
  answerMode: z.enum(["single", "multiple"]).default("single"),
  reviewLater: z.boolean().default(false),
  explanation: z.string().optional(),
  explanationImageUrls: z.array(z.string()).default([]),
  referenceUrl: z.string().url().optional().or(z.literal("")),
  category: z.string().optional(),
  difficulty: z.number().min(1).max(5).optional(),
  pageNumber: z.number().min(1).optional(),
});

export const insertChoiceSchema = createInsertSchema(choices).pick({
  choiceText: true,
  imageUrl: true,
  isCorrect: true,
  orderIndex: true,
}).extend({
  choiceText: z.string().default(""),
  imageUrl: z.string().optional(),
  isCorrect: z.boolean().default(false),
  orderIndex: z.number().default(0),
});

export const insertAnswerHistorySchema = createInsertSchema(answerHistory).pick({
  questionId: true,
  selectedChoiceId: true,
  selectedChoiceIds: true,
  isCorrect: true,
}).extend({
  selectedChoiceIds: z.array(z.string()).default([]),
});

export const insertUserReviewMarkSchema = createInsertSchema(userReviewMarks).pick({
  questionId: true,
});

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export type InsertSubject = z.infer<typeof insertSubjectSchema>;
export type Subject = typeof subjects.$inferSelect;

export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questions.$inferSelect;

export type InsertChoice = z.infer<typeof insertChoiceSchema>;
export type Choice = typeof choices.$inferSelect;

export type InsertAnswerHistory = z.infer<typeof insertAnswerHistorySchema>;
export type AnswerHistory = typeof answerHistory.$inferSelect;

export type InsertUserReviewMark = z.infer<typeof insertUserReviewMarkSchema>;
export type UserReviewMark = typeof userReviewMarks.$inferSelect;

// Extended types for frontend
export type QuestionWithChoices = Question & {
  choices: Choice[];
};

export type SubjectWithStats = Subject & {
  questionCount: number;
  answeredCount: number;
  correctCount: number;
};

export type ProgressStats = {
  totalQuestions: number;
  totalAnswered: number;
  totalCorrect: number;
  accuracyRate: number;
  overcomeQuestionsCount: number;
  subjectStats: {
    subjectId: string;
    subjectName: string;
    totalQuestions: number;
    totalAnswered: number;
    totalCorrect: number;
    accuracy: number;
  }[];
  categoryStats: {
    category: string;
    total: number;
    correct: number;
    accuracy: number;
  }[];
  reviewMarksByCategory: {
    subjectName: string;
    category: string;
    count: number;
  }[];
  recentHistory: (AnswerHistory & {
    question: Question;
  })[];
};

// Login schema (separate from insert)
export const loginSchema = z.object({
  email: z.string().email("有効なメールアドレスを入力してください"),
  password: z.string().min(1, "パスワードを入力してください"),
});

export type LoginInput = z.infer<typeof loginSchema>;
