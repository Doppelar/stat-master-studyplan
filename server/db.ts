import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool, { schema });

// Schema status cache - populated on startup
export const schemaStatus = {
  questionsHasInstruction: true,
  questionsHasQuestionNumber: true,
  questionsHasTitle: true,
  questionsHasChoiceLabelStyle: true,
  questionsHasImageUrls: true,
  questionsHasExplanationImageUrls: true,
  questionsHasAnswerMode: true,
  questionsHasReviewLater: false,
  choicesHasImageUrl: true,
  checked: false,
};

// Check schema on startup and auto-migrate if needed
export async function checkSchemaStatus(): Promise<void> {
  try {
    // Check subjects columns
    const subjectsResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'subjects'
    `);
    const subjectsColumns = subjectsResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] subjects columns:", subjectsColumns.join(", "));

    // Add is_public column to subjects if missing
    const hasIsPublic = subjectsColumns.includes("is_public");
    if (!hasIsPublic) {
      console.log("[SCHEMA] Adding missing 'is_public' column to subjects...");
      await pool.query(`ALTER TABLE subjects ADD COLUMN is_public boolean NOT NULL DEFAULT true`);
    }

    // Check questions columns
    const questionsResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'questions'
    `);
    const questionsColumns = questionsResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] questions columns:", questionsColumns.join(", "));

    // Identify missing columns
    const hasInstruction = questionsColumns.includes("instruction");
    const hasQuestionNumber = questionsColumns.includes("question_number");
    const hasTitle = questionsColumns.includes("title");
    const hasChoiceLabelStyle = questionsColumns.includes("choice_label_style");
    const hasImageUrls = questionsColumns.includes("image_urls");

    // Auto-migrate missing columns
    const migrations: string[] = [];
    
    if (!hasInstruction) {
      console.log("[SCHEMA] Adding missing 'instruction' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN instruction text`);
      migrations.push("instruction");
    }
    
    if (!hasQuestionNumber) {
      console.log("[SCHEMA] Adding missing 'question_number' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN question_number integer DEFAULT 1`);
      migrations.push("question_number");
    }
    
    if (!hasTitle) {
      console.log("[SCHEMA] Adding missing 'title' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN title text`);
      migrations.push("title");
    }
    
    if (!hasChoiceLabelStyle) {
      console.log("[SCHEMA] Adding missing 'choice_label_style' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN choice_label_style text DEFAULT 'alphabet'`);
      migrations.push("choice_label_style");
    }
    
    if (!hasImageUrls) {
      console.log("[SCHEMA] Adding missing 'image_urls' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN image_urls text[] DEFAULT ARRAY[]::text[]`);
      migrations.push("image_urls");
    }
    
    const hasExplanationImageUrls = questionsColumns.includes("explanation_image_urls");
    if (!hasExplanationImageUrls) {
      console.log("[SCHEMA] Adding missing 'explanation_image_urls' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN explanation_image_urls text[] DEFAULT ARRAY[]::text[]`);
      migrations.push("explanation_image_urls");
    }
    
    const hasAnswerMode = questionsColumns.includes("answer_mode");
    if (!hasAnswerMode) {
      console.log("[SCHEMA] Adding missing 'answer_mode' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN answer_mode text DEFAULT 'single'`);
      migrations.push("answer_mode");
    }
    
    const hasReviewLater = questionsColumns.includes("review_later");
    if (!hasReviewLater) {
      console.log("[SCHEMA] Adding missing 'review_later' column...");
      await pool.query(`ALTER TABLE questions ADD COLUMN review_later boolean DEFAULT false`);
      migrations.push("review_later");
    }
    
    // Check choices columns
    const choicesResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'choices'
    `);
    const choicesColumns = choicesResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] choices columns:", choicesColumns.join(", "));
    
    const choicesHasImageUrl = choicesColumns.includes("image_url");
    if (!choicesHasImageUrl) {
      console.log("[SCHEMA] Adding missing 'image_url' column to choices...");
      await pool.query(`ALTER TABLE choices ADD COLUMN image_url text`);
      migrations.push("choices.image_url");
    }
    
    // Check answer_history columns
    const historyResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'answer_history'
    `);
    const historyColumns = historyResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] answer_history columns:", historyColumns.join(", "));
    
    const hasSelectedChoiceIds = historyColumns.includes("selected_choice_ids");
    if (!hasSelectedChoiceIds) {
      console.log("[SCHEMA] Adding missing 'selected_choice_ids' column to answer_history...");
      await pool.query(`ALTER TABLE answer_history ADD COLUMN selected_choice_ids text[] DEFAULT ARRAY[]::text[]`);
      migrations.push("answer_history.selected_choice_ids");
    }
    
    // Update schema status
    schemaStatus.questionsHasImageUrls = true;
    schemaStatus.questionsHasExplanationImageUrls = true;
    schemaStatus.questionsHasAnswerMode = true;
    schemaStatus.questionsHasReviewLater = true;
    schemaStatus.choicesHasImageUrl = true;

    if (migrations.length > 0) {
      console.log("[SCHEMA] Auto-migrated columns:", migrations.join(", "));
    }

    // Update schema status (all columns should now exist)
    schemaStatus.questionsHasInstruction = true;
    schemaStatus.questionsHasQuestionNumber = true;
    schemaStatus.questionsHasTitle = true;
    schemaStatus.checked = true;

    console.log("[SCHEMA] All required columns present");
  } catch (error) {
    console.error("[SCHEMA] Error checking/migrating schema:", error);
    // Set status based on what we know
    schemaStatus.checked = true;
  }
}
