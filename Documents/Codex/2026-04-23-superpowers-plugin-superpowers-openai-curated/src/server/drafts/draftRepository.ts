import { nanoid } from "nanoid";
import {
  type AutomationRun,
  type AutomationRunStatus,
  automationRunSchema,
  type Draft,
  type DraftStatus,
  draftSchema,
  type UpsertDraftInput,
  upsertDraftSchema
} from "../../shared/schemas";
import type { SqliteDatabase } from "../db/connection";

type DraftRow = {
  id: string;
  topic: string;
  template: string;
  selected_title: string;
  title_options_json: string;
  body: string;
  hashtags_json: string;
  cover_ideas_json: string;
  fact_checks_json: string;
  image_paths_json: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type AutomationRunRow = {
  id: string;
  draft_id: string;
  status: string;
  message: string;
  created_at: string;
};

function nowIso() {
  return new Date().toISOString();
}

function parseJsonArray(value: string) {
  const parsed = JSON.parse(value) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("Stored JSON field must be an array");
  }
  return parsed;
}

function rowToDraft(row: DraftRow): Draft {
  return draftSchema.parse({
    id: row.id,
    topic: row.topic,
    template: row.template,
    selectedTitle: row.selected_title,
    titleOptions: parseJsonArray(row.title_options_json),
    body: row.body,
    hashtags: parseJsonArray(row.hashtags_json),
    coverIdeas: parseJsonArray(row.cover_ideas_json),
    factChecks: parseJsonArray(row.fact_checks_json),
    imagePaths: parseJsonArray(row.image_paths_json),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToAutomationRun(row: AutomationRunRow): AutomationRun {
  return automationRunSchema.parse({
    id: row.id,
    draftId: row.draft_id,
    status: row.status,
    message: row.message,
    createdAt: row.created_at
  });
}

export function createDraftRepository(db: SqliteDatabase) {
  const createDraftStmt = db.prepare(`
    INSERT INTO drafts (
      id, topic, template, selected_title, title_options_json, body, hashtags_json,
      cover_ideas_json, fact_checks_json, image_paths_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateDraftStmt = db.prepare(`
    UPDATE drafts
    SET topic = ?, template = ?, selected_title = ?, title_options_json = ?, body = ?,
        hashtags_json = ?, cover_ideas_json = ?, fact_checks_json = ?,
        image_paths_json = ?, updated_at = ?
    WHERE id = ?
  `);

  const setStatusStmt = db.prepare("UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?");
  const listDraftsStmt = db.prepare("SELECT * FROM drafts ORDER BY updated_at DESC");
  const getDraftStmt = db.prepare("SELECT * FROM drafts WHERE id = ?");
  const createAutomationRunStmt = db.prepare(`
    INSERT INTO automation_runs (id, draft_id, status, message, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const getAutomationRunStmt = db.prepare("SELECT * FROM automation_runs WHERE id = ?");

  const listDrafts = () => {
    const rows = listDraftsStmt.all() as DraftRow[];
    return rows.map(rowToDraft);
  };

  const getDraft = (id: string) => {
    const row = getDraftStmt.get(id) as DraftRow | undefined;
    return row ? rowToDraft(row) : null;
  };

  const createDraft = (input: UpsertDraftInput): Draft => {
    const parsed = upsertDraftSchema.parse(input);
    const id = nanoid();
    const createdAt = nowIso();

    createDraftStmt.run(
      id,
      parsed.topic,
      parsed.template,
      parsed.selectedTitle,
      JSON.stringify(parsed.titleOptions),
      parsed.body,
      JSON.stringify(parsed.hashtags),
      JSON.stringify(parsed.coverIdeas),
      JSON.stringify(parsed.factChecks),
      JSON.stringify(parsed.imagePaths),
      "draft",
      createdAt,
      createdAt
    );

    return getDraft(id) as Draft;
  };

  const updateDraft = (id: string, input: UpsertDraftInput): Draft | null => {
    const parsed = upsertDraftSchema.parse(input);
    const updatedAt = nowIso();
    const result = updateDraftStmt.run(
      parsed.topic,
      parsed.template,
      parsed.selectedTitle,
      JSON.stringify(parsed.titleOptions),
      parsed.body,
      JSON.stringify(parsed.hashtags),
      JSON.stringify(parsed.coverIdeas),
      JSON.stringify(parsed.factChecks),
      JSON.stringify(parsed.imagePaths),
      updatedAt,
      id
    );

    return result.changes === 0 ? null : getDraft(id);
  };

  const setDraftStatus = (id: string, status: DraftStatus): Draft | null => {
    const updatedAt = nowIso();
    const result = setStatusStmt.run(status, updatedAt, id);
    return result.changes === 0 ? null : getDraft(id);
  };

  const createAutomationRun = (draftId: string, status: AutomationRunStatus, message: string): AutomationRun => {
    const id = nanoid();
    const createdAt = nowIso();

    createAutomationRunStmt.run(id, draftId, status, message, createdAt);

    return getAutomationRun(id) as AutomationRun;
  };

  const getAutomationRun = (id: string): AutomationRun | null => {
    const row = getAutomationRunStmt.get(id) as AutomationRunRow | undefined;
    return row ? rowToAutomationRun(row) : null;
  };

  return {
    listDrafts,
    getDraft,
    createDraft,
    updateDraft,
    setDraftStatus,
    createAutomationRun,
    getAutomationRun
  };
}
