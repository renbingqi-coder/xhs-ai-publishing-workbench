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
  `);
}
