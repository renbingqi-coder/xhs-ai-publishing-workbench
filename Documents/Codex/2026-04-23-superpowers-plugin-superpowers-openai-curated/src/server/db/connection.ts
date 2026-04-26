import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type SqliteDatabase = Database.Database;

export function openDatabase(databasePath: string): SqliteDatabase {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  migrate(db);
  return db;
}

export function migrate(db: SqliteDatabase) {
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      template TEXT NOT NULL,
      selected_title TEXT NOT NULL,
      title_options_json TEXT NOT NULL,
      body TEXT NOT NULL,
      hashtags_json TEXT NOT NULL,
      cover_ideas_json TEXT NOT NULL,
      fact_checks_json TEXT NOT NULL,
      image_paths_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      draft_id TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (draft_id) REFERENCES drafts(id)
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      profile_key TEXT NOT NULL UNIQUE,
      publish_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      default_window_start TEXT NOT NULL,
      default_window_end TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_personas (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL UNIQUE,
      tone TEXT NOT NULL,
      audience TEXT NOT NULL,
      style_rules_json TEXT NOT NULL,
      banned_phrases_json TEXT NOT NULL,
      tag_preferences_json TEXT NOT NULL,
      prompt_template TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS account_profile_checks (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      checked_at TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matrix_jobs (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      source_brief TEXT NOT NULL,
      image_paths_json TEXT NOT NULL,
      window_start TEXT NOT NULL,
      window_end TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matrix_job_items (
      id TEXT PRIMARY KEY,
      matrix_job_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      draft_id TEXT NOT NULL,
      planned_publish_at TEXT NOT NULL,
      review_status TEXT NOT NULL,
      run_status TEXT NOT NULL,
      attempt_count INTEGER NOT NULL,
      last_attempt_at TEXT,
      error_message TEXT,
      last_run_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (matrix_job_id) REFERENCES matrix_jobs(id) ON DELETE CASCADE,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (draft_id) REFERENCES drafts(id) ON DELETE CASCADE,
      FOREIGN KEY (last_run_id) REFERENCES automation_runs(id)
    );

    CREATE INDEX IF NOT EXISTS matrix_job_items_due_idx
      ON matrix_job_items(run_status, planned_publish_at);
    CREATE INDEX IF NOT EXISTS matrix_job_items_review_idx
      ON matrix_job_items(review_status, planned_publish_at);
    CREATE INDEX IF NOT EXISTS account_profile_checks_account_idx
      ON account_profile_checks(account_id, checked_at DESC);
  `);
}
