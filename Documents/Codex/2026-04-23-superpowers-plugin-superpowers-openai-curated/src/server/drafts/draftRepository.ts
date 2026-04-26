import { nanoid } from "nanoid";
import { z } from "zod";
import {
  type Account,
  accountPersonaSchema,
  type AccountPersona,
  accountProfileCheckSchema,
  type AccountProfileCheck,
  type AccountProfileCheckStatus,
  accountSchema,
  type AutomationRun,
  type AutomationRunStatus,
  automationRunSchema,
  type Draft,
  type DraftStatus,
  draftSchema,
  matrixJobItemSchema,
  matrixJobItemSummarySchema,
  type MatrixJobItem,
  type MatrixJobItemSummary,
  matrixJobSchema,
  type MatrixJob,
  type MatrixReviewStatus,
  type MatrixRunStatus,
  type UpsertAccountInput,
  type UpsertAccountPersonaInput,
  type UpsertDraftInput,
  upsertAccountPersonaSchema,
  upsertAccountSchema,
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

type AccountRow = {
  id: string;
  name: string;
  profile_key: string;
  publish_mode: string;
  status: string;
  default_window_start: string;
  default_window_end: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

type AccountPersonaRow = {
  id: string;
  account_id: string;
  tone: string;
  audience: string;
  style_rules_json: string;
  banned_phrases_json: string;
  tag_preferences_json: string;
  prompt_template: string;
  created_at: string;
  updated_at: string;
};

type AccountProfileCheckRow = {
  id: string;
  account_id: string;
  checked_at: string;
  status: string;
  message: string;
};

type MatrixJobRow = {
  id: string;
  topic: string;
  source_brief: string;
  image_paths_json: string;
  window_start: string;
  window_end: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type MatrixJobItemRow = {
  id: string;
  matrix_job_id: string;
  account_id: string;
  draft_id: string;
  planned_publish_at: string;
  review_status: string;
  run_status: string;
  attempt_count: number;
  last_attempt_at: string | null;
  error_message: string | null;
  last_run_id: string | null;
  created_at: string;
  updated_at: string;
};

type MatrixJobItemSummaryRow = MatrixJobItemRow & {
  account_name: string;
  profile_key: string;
  publish_mode: string;
  selected_title: string;
  topic: string;
};

const createMatrixJobItemInputSchema = z.object({
  matrixJobId: z.string().trim().min(1),
  accountId: z.string().trim().min(1),
  draftId: z.string().trim().min(1),
  plannedPublishAt: z.string().trim().min(1),
  reviewStatus: z.enum(["not_required", "pending", "approved", "rejected", "expired"]),
  runStatus: z.enum(["queued", "running", "succeeded", "failed", "skipped"])
});

const markMatrixItemRunStateSchema = z.object({
  reviewStatus: z.enum(["not_required", "pending", "approved", "rejected", "expired"]).optional(),
  runStatus: z.enum(["queued", "running", "succeeded", "failed", "skipped"]).optional(),
  attemptCount: z.number().int().min(0).optional(),
  lastAttemptAt: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  lastRunId: z.string().nullable().optional()
});

const createMatrixJobInputSchema = z.object({
  topic: z.string().trim().min(1),
  sourceBrief: z.string().trim().default(""),
  imagePaths: z.array(z.string().trim().min(1)).default([]),
  windowStart: z.string().trim().min(1),
  windowEnd: z.string().trim().min(1)
});

function nowIso() {
  return new Date().toISOString();
}

function parseJsonArray<T = unknown>(value: string): T[] {
  const parsed = JSON.parse(value) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("Stored JSON field must be an array");
  }
  return parsed as T[];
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

function rowToAccount(row: AccountRow): Account {
  return accountSchema.parse({
    id: row.id,
    name: row.name,
    profileKey: row.profile_key,
    publishMode: row.publish_mode,
    status: row.status,
    defaultWindowStart: row.default_window_start,
    defaultWindowEnd: row.default_window_end,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToAccountPersona(row: AccountPersonaRow): AccountPersona {
  return accountPersonaSchema.parse({
    id: row.id,
    accountId: row.account_id,
    tone: row.tone,
    audience: row.audience,
    styleRules: parseJsonArray(row.style_rules_json),
    bannedPhrases: parseJsonArray(row.banned_phrases_json),
    tagPreferences: parseJsonArray(row.tag_preferences_json),
    promptTemplate: row.prompt_template,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToAccountProfileCheck(row: AccountProfileCheckRow): AccountProfileCheck {
  return accountProfileCheckSchema.parse({
    id: row.id,
    accountId: row.account_id,
    checkedAt: row.checked_at,
    status: row.status,
    message: row.message
  });
}

function rowToMatrixJob(row: MatrixJobRow): MatrixJob {
  return matrixJobSchema.parse({
    id: row.id,
    topic: row.topic,
    sourceBrief: row.source_brief,
    imagePaths: parseJsonArray(row.image_paths_json),
    windowStart: row.window_start,
    windowEnd: row.window_end,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToMatrixJobItem(row: MatrixJobItemRow): MatrixJobItem {
  return matrixJobItemSchema.parse({
    id: row.id,
    matrixJobId: row.matrix_job_id,
    accountId: row.account_id,
    draftId: row.draft_id,
    plannedPublishAt: row.planned_publish_at,
    reviewStatus: row.review_status,
    runStatus: row.run_status,
    attemptCount: row.attempt_count,
    lastAttemptAt: row.last_attempt_at,
    errorMessage: row.error_message,
    lastRunId: row.last_run_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToMatrixJobItemSummary(row: MatrixJobItemSummaryRow): MatrixJobItemSummary {
  return matrixJobItemSummarySchema.parse({
    id: row.id,
    matrixJobId: row.matrix_job_id,
    accountId: row.account_id,
    draftId: row.draft_id,
    plannedPublishAt: row.planned_publish_at,
    reviewStatus: row.review_status,
    runStatus: row.run_status,
    attemptCount: row.attempt_count,
    lastAttemptAt: row.last_attempt_at,
    errorMessage: row.error_message,
    lastRunId: row.last_run_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    accountName: row.account_name,
    profileKey: row.profile_key,
    publishMode: row.publish_mode,
    selectedTitle: row.selected_title,
    topic: row.topic
  });
}

function buildItemSummarySelect() {
  return `
    SELECT
      items.*,
      accounts.name AS account_name,
      accounts.profile_key,
      accounts.publish_mode,
      drafts.selected_title,
      jobs.topic
    FROM matrix_job_items items
    JOIN accounts ON accounts.id = items.account_id
    JOIN drafts ON drafts.id = items.draft_id
    JOIN matrix_jobs jobs ON jobs.id = items.matrix_job_id
  `;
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

  const createAccountStmt = db.prepare(`
    INSERT INTO accounts (
      id, name, profile_key, publish_mode, status, default_window_start,
      default_window_end, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateAccountStmt = db.prepare(`
    UPDATE accounts
    SET name = ?, profile_key = ?, publish_mode = ?, status = ?, default_window_start = ?,
        default_window_end = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `);
  const listAccountsStmt = db.prepare("SELECT * FROM accounts ORDER BY created_at ASC");
  const getAccountStmt = db.prepare("SELECT * FROM accounts WHERE id = ?");
  const upsertAccountPersonaStmt = db.prepare(`
    INSERT INTO account_personas (
      id, account_id, tone, audience, style_rules_json, banned_phrases_json,
      tag_preferences_json, prompt_template, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET
      tone = excluded.tone,
      audience = excluded.audience,
      style_rules_json = excluded.style_rules_json,
      banned_phrases_json = excluded.banned_phrases_json,
      tag_preferences_json = excluded.tag_preferences_json,
      prompt_template = excluded.prompt_template,
      updated_at = excluded.updated_at
  `);
  const getAccountPersonaStmt = db.prepare("SELECT * FROM account_personas WHERE account_id = ?");
  const createAccountProfileCheckStmt = db.prepare(`
    INSERT INTO account_profile_checks (id, account_id, checked_at, status, message)
    VALUES (?, ?, ?, ?, ?)
  `);
  const listAccountProfileChecksStmt = db.prepare(`
    SELECT * FROM account_profile_checks
    WHERE account_id = ?
    ORDER BY checked_at DESC
  `);

  const createMatrixJobStmt = db.prepare(`
    INSERT INTO matrix_jobs (
      id, topic, source_brief, image_paths_json, window_start, window_end, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const setMatrixJobStatusStmt = db.prepare(`
    UPDATE matrix_jobs
    SET status = ?, updated_at = ?
    WHERE id = ?
  `);
  const listMatrixJobsStmt = db.prepare("SELECT * FROM matrix_jobs ORDER BY created_at DESC");
  const getMatrixJobStmt = db.prepare("SELECT * FROM matrix_jobs WHERE id = ?");
  const createMatrixJobItemStmt = db.prepare(`
    INSERT INTO matrix_job_items (
      id, matrix_job_id, account_id, draft_id, planned_publish_at, review_status, run_status,
      attempt_count, last_attempt_at, error_message, last_run_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const getMatrixJobItemStmt = db.prepare("SELECT * FROM matrix_job_items WHERE id = ?");
  const listMatrixJobItemsStmt = db.prepare(`
    ${buildItemSummarySelect()}
    WHERE items.matrix_job_id = ?
    ORDER BY items.planned_publish_at ASC, items.created_at ASC
  `);
  const listReviewQueueStmt = db.prepare(`
    ${buildItemSummarySelect()}
    WHERE items.review_status = 'pending'
      AND items.run_status = 'queued'
    ORDER BY items.planned_publish_at ASC, items.created_at ASC
  `);
  const listDueMatrixItemsStmt = db.prepare(`
    ${buildItemSummarySelect()}
    WHERE items.planned_publish_at <= ?
      AND items.run_status IN ('queued', 'running')
    ORDER BY items.planned_publish_at ASC, items.created_at ASC
  `);

  const listDrafts = () => (listDraftsStmt.all() as DraftRow[]).map(rowToDraft);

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

  const listAccounts = () => (listAccountsStmt.all() as AccountRow[]).map(rowToAccount);

  const getAccount = (id: string) => {
    const row = getAccountStmt.get(id) as AccountRow | undefined;
    return row ? rowToAccount(row) : null;
  };

  const createAccount = (input: UpsertAccountInput): Account => {
    const parsed = upsertAccountSchema.parse(input);
    const id = nanoid();
    const createdAt = nowIso();
    createAccountStmt.run(
      id,
      parsed.name,
      parsed.profileKey,
      parsed.publishMode,
      "active",
      parsed.defaultWindowStart,
      parsed.defaultWindowEnd,
      parsed.notes,
      createdAt,
      createdAt
    );
    return getAccount(id) as Account;
  };

  const updateAccount = (
    id: string,
    input: UpsertAccountInput & { status?: Account["status"] }
  ): Account | null => {
    const parsed = upsertAccountSchema.parse(input);
    const existing = getAccount(id);
    if (!existing) {
      return null;
    }
    const updatedAt = nowIso();
    const result = updateAccountStmt.run(
      parsed.name,
      parsed.profileKey,
      parsed.publishMode,
      input.status ?? existing.status,
      parsed.defaultWindowStart,
      parsed.defaultWindowEnd,
      parsed.notes,
      updatedAt,
      id
    );
    return result.changes === 0 ? null : getAccount(id);
  };

  const upsertAccountPersona = (accountId: string, input: UpsertAccountPersonaInput): AccountPersona => {
    const parsed = upsertAccountPersonaSchema.parse(input);
    const existing = getAccountPersona(accountId);
    const timestamp = nowIso();
    const id = existing?.id ?? nanoid();
    const createdAt = existing?.createdAt ?? timestamp;

    upsertAccountPersonaStmt.run(
      id,
      accountId,
      parsed.tone,
      parsed.audience,
      JSON.stringify(parsed.styleRules),
      JSON.stringify(parsed.bannedPhrases),
      JSON.stringify(parsed.tagPreferences),
      parsed.promptTemplate,
      createdAt,
      timestamp
    );

    return getAccountPersona(accountId) as AccountPersona;
  };

  const getAccountPersona = (accountId: string) => {
    const row = getAccountPersonaStmt.get(accountId) as AccountPersonaRow | undefined;
    return row ? rowToAccountPersona(row) : null;
  };

  const recordAccountProfileCheck = (
    accountId: string,
    status: AccountProfileCheckStatus,
    message: string
  ): AccountProfileCheck => {
    const id = nanoid();
    const checkedAt = nowIso();
    createAccountProfileCheckStmt.run(id, accountId, checkedAt, status, message);
    return accountProfileCheckSchema.parse({ id, accountId, checkedAt, status, message });
  };

  const listAccountProfileChecks = (accountId: string) =>
    (listAccountProfileChecksStmt.all(accountId) as AccountProfileCheckRow[]).map(rowToAccountProfileCheck);

  const createMatrixJob = (input: z.input<typeof createMatrixJobInputSchema>): MatrixJob => {
    const parsed = createMatrixJobInputSchema.parse(input);
    const id = nanoid();
    const createdAt = nowIso();
    createMatrixJobStmt.run(
      id,
      parsed.topic,
      parsed.sourceBrief,
      JSON.stringify(parsed.imagePaths),
      parsed.windowStart,
      parsed.windowEnd,
      "drafting",
      createdAt,
      createdAt
    );
    return getMatrixJob(id) as MatrixJob;
  };

  const getMatrixJob = (id: string) => {
    const row = getMatrixJobStmt.get(id) as MatrixJobRow | undefined;
    return row ? rowToMatrixJob(row) : null;
  };

  const listMatrixJobs = () => (listMatrixJobsStmt.all() as MatrixJobRow[]).map(rowToMatrixJob);

  const setMatrixJobStatus = (id: string, status: MatrixJob["status"]) => {
    const updatedAt = nowIso();
    const result = setMatrixJobStatusStmt.run(status, updatedAt, id);
    return result.changes === 0 ? null : getMatrixJob(id);
  };

  const createMatrixJobItem = (
    input: z.input<typeof createMatrixJobItemInputSchema>
  ): MatrixJobItem => {
    const parsed = createMatrixJobItemInputSchema.parse(input);
    const id = nanoid();
    const createdAt = nowIso();
    createMatrixJobItemStmt.run(
      id,
      parsed.matrixJobId,
      parsed.accountId,
      parsed.draftId,
      parsed.plannedPublishAt,
      parsed.reviewStatus,
      parsed.runStatus,
      0,
      null,
      null,
      null,
      createdAt,
      createdAt
    );
    return getMatrixJobItem(id) as MatrixJobItem;
  };

  const getMatrixJobItem = (id: string) => {
    const row = getMatrixJobItemStmt.get(id) as MatrixJobItemRow | undefined;
    return row ? rowToMatrixJobItem(row) : null;
  };

  const listMatrixJobItems = (matrixJobId: string) =>
    (listMatrixJobItemsStmt.all(matrixJobId) as MatrixJobItemSummaryRow[]).map(rowToMatrixJobItemSummary);

  const listReviewQueue = () =>
    (listReviewQueueStmt.all() as MatrixJobItemSummaryRow[]).map(rowToMatrixJobItemSummary);

  const listDueMatrixItems = (atIso: string) =>
    (listDueMatrixItemsStmt.all(atIso) as MatrixJobItemSummaryRow[]).map(rowToMatrixJobItemSummary);

  const markMatrixItemRunState = (
    itemId: string,
    patch: z.input<typeof markMatrixItemRunStateSchema>
  ): MatrixJobItem | null => {
    const parsed = markMatrixItemRunStateSchema.parse(patch);
    const existing = getMatrixJobItem(itemId);
    if (!existing) {
      return null;
    }

    const nextReviewStatus: MatrixReviewStatus = parsed.reviewStatus ?? existing.reviewStatus;
    const nextRunStatus: MatrixRunStatus = parsed.runStatus ?? existing.runStatus;
    const nextAttemptCount = parsed.attemptCount ?? existing.attemptCount;
    const nextLastAttemptAt =
      Object.prototype.hasOwnProperty.call(parsed, "lastAttemptAt") ? parsed.lastAttemptAt ?? null : existing.lastAttemptAt;
    const nextErrorMessage =
      Object.prototype.hasOwnProperty.call(parsed, "errorMessage") ? parsed.errorMessage ?? null : existing.errorMessage;
    const nextLastRunId =
      Object.prototype.hasOwnProperty.call(parsed, "lastRunId") ? parsed.lastRunId ?? null : existing.lastRunId;

    const stmt = db.prepare(`
      UPDATE matrix_job_items
      SET review_status = ?, run_status = ?, attempt_count = ?, last_attempt_at = ?,
          error_message = ?, last_run_id = ?, updated_at = ?
      WHERE id = ?
    `);
    stmt.run(
      nextReviewStatus,
      nextRunStatus,
      nextAttemptCount,
      nextLastAttemptAt,
      nextErrorMessage,
      nextLastRunId,
      nowIso(),
      itemId
    );
    return getMatrixJobItem(itemId);
  };

  const approveMatrixItem = (itemId: string) =>
    markMatrixItemRunState(itemId, {
      reviewStatus: "approved",
      runStatus: "queued",
      errorMessage: null
    });

  const rejectMatrixItem = (itemId: string) =>
    markMatrixItemRunState(itemId, {
      reviewStatus: "rejected",
      runStatus: "skipped"
    });

  return {
    listDrafts,
    getDraft,
    createDraft,
    updateDraft,
    setDraftStatus,
    createAutomationRun,
    getAutomationRun,
    listAccounts,
    getAccount,
    createAccount,
    updateAccount,
    upsertAccountPersona,
    getAccountPersona,
    recordAccountProfileCheck,
    listAccountProfileChecks,
    createMatrixJob,
    getMatrixJob,
    listMatrixJobs,
    setMatrixJobStatus,
    createMatrixJobItem,
    getMatrixJobItem,
    listMatrixJobItems,
    listReviewQueue,
    listDueMatrixItems,
    markMatrixItemRunState,
    approveMatrixItem,
    rejectMatrixItem
  };
}
