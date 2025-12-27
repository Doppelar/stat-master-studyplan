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
  checked: false,
};

// Check schema on startup
export async function checkSchemaStatus(): Promise<void> {
  try {
    // Check subjects columns
    const subjectsResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'subjects'
    `);
    const subjectsColumns = subjectsResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] subjects columns:", subjectsColumns.join(", "));

    // Check questions columns
    const questionsResult = await pool.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'questions'
    `);
    const questionsColumns = questionsResult.rows.map((r: any) => r.column_name);
    console.log("[SCHEMA] questions columns:", questionsColumns.join(", "));

    // Update schema status
    schemaStatus.questionsHasInstruction = questionsColumns.includes("instruction");
    schemaStatus.questionsHasQuestionNumber = questionsColumns.includes("question_number");
    schemaStatus.questionsHasTitle = questionsColumns.includes("title");
    schemaStatus.checked = true;

    // Log warnings for missing columns
    const missingColumns: string[] = [];
    if (!schemaStatus.questionsHasInstruction) missingColumns.push("instruction");
    if (!schemaStatus.questionsHasQuestionNumber) missingColumns.push("question_number");
    if (!schemaStatus.questionsHasTitle) missingColumns.push("title");

    if (missingColumns.length > 0) {
      console.warn("[SCHEMA] WARNING: questions table missing columns:", missingColumns.join(", "));
      console.warn("[SCHEMA] Run POST /api/migrate to add missing columns");
    } else {
      console.log("[SCHEMA] All required columns present");
    }
  } catch (error) {
    console.error("[SCHEMA] Error checking schema:", error);
  }
}
