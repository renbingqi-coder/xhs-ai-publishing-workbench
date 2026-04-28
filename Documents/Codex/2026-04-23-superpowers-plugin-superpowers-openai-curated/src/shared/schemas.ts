import { z } from "zod";
import { normalizeXiaohongshuTitle, XIAOHONGSHU_TITLE_MAX_CHARS } from "./title";

export const templateSchema = z.enum(["auto", "shopping", "local", "knowledge", "personal"]);
export type NoteTemplate = z.infer<typeof templateSchema>;

export const draftStatusSchema = z.enum(["draft", "ready", "filled", "published", "failed"]);
export type DraftStatus = z.infer<typeof draftStatusSchema>;

export const automationRunStatusSchema = z.enum([
  "started",
  "waiting_login",
  "filled",
  "published",
  "failed",
  "cancelled"
]);
export type AutomationRunStatus = z.infer<typeof automationRunStatusSchema>;

const nonEmptyString = z.string().trim().min(1);
const titleSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => normalizeXiaohongshuTitle(value))
  .pipe(z.string().min(1).max(XIAOHONGSHU_TITLE_MAX_CHARS));
const optionalText = z.string().trim().default("");
const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM");
const isoDateTimeSchema = z.string().datetime({ offset: true });
const stringListSchema = z.array(nonEmptyString);

export const hashtagSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.replace(/^#+/, "").trim())
  .pipe(z.string().min(1));

export const generatedNoteSchema = z.object({
  titleOptions: z.array(titleSchema).length(5),
  body: nonEmptyString,
  hashtags: z.array(hashtagSchema).min(1).max(20),
  coverIdeas: z.array(nonEmptyString).min(1).max(5),
  factChecks: z.array(nonEmptyString).min(1).max(12),
  template: templateSchema
});
export type GeneratedNote = z.infer<typeof generatedNoteSchema>;

export const upsertDraftSchema = z.object({
  topic: nonEmptyString,
  template: templateSchema,
  selectedTitle: titleSchema,
  titleOptions: z.array(titleSchema).length(5),
  body: nonEmptyString,
  hashtags: z.array(hashtagSchema).min(1).max(20),
  coverIdeas: z.array(nonEmptyString).min(1).max(5),
  factChecks: z.array(nonEmptyString).min(1).max(12),
  imagePaths: z.array(z.string().trim().min(1)).default([])
});
export type UpsertDraftInput = z.input<typeof upsertDraftSchema>;
export type ParsedUpsertDraftInput = z.output<typeof upsertDraftSchema>;

export const draftSchema = upsertDraftSchema.extend({
  id: nonEmptyString,
  status: draftStatusSchema,
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type Draft = z.infer<typeof draftSchema>;

export const automationRunSchema = z.object({
  id: nonEmptyString,
  draftId: nonEmptyString,
  status: automationRunStatusSchema,
  message: z.string(),
  createdAt: nonEmptyString
});
export type AutomationRun = z.infer<typeof automationRunSchema>;

export const draftPublishAccountSchema = z.object({
  accountId: nonEmptyString
});
export type DraftPublishAccountInput = z.infer<typeof draftPublishAccountSchema>;

export const imageUploadResponseSchema = z.object({
  imagePaths: z.array(z.string().trim().min(1)).min(1)
});
export type ImageUploadResponse = z.infer<typeof imageUploadResponseSchema>;

export const accountPublishModeSchema = z.enum(["auto", "review"]);
export type AccountPublishMode = z.infer<typeof accountPublishModeSchema>;

export const accountStatusSchema = z.enum(["active", "paused", "login_expired"]);
export type AccountStatus = z.infer<typeof accountStatusSchema>;

export const upsertAccountSchema = z.object({
  name: nonEmptyString,
  profileKey: nonEmptyString,
  publishMode: accountPublishModeSchema,
  defaultWindowStart: timeOfDaySchema,
  defaultWindowEnd: timeOfDaySchema,
  notes: optionalText
});
export type UpsertAccountInput = z.input<typeof upsertAccountSchema>;

export const accountSchema = upsertAccountSchema.extend({
  id: nonEmptyString,
  status: accountStatusSchema,
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type Account = z.infer<typeof accountSchema>;

export const upsertAccountPersonaSchema = z.object({
  tone: nonEmptyString,
  audience: nonEmptyString,
  styleRules: stringListSchema.default([]),
  bannedPhrases: stringListSchema.default([]),
  tagPreferences: stringListSchema.default([]),
  promptTemplate: optionalText
});
export type UpsertAccountPersonaInput = z.input<typeof upsertAccountPersonaSchema>;

export const accountPersonaSchema = upsertAccountPersonaSchema.extend({
  id: nonEmptyString,
  accountId: nonEmptyString,
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type AccountPersona = z.infer<typeof accountPersonaSchema>;

export const saveAccountRequestSchema = upsertAccountSchema.extend({
  status: accountStatusSchema.optional(),
  persona: upsertAccountPersonaSchema
});
export type SaveAccountRequest = z.infer<typeof saveAccountRequestSchema>;

export const accountProfileCheckStatusSchema = z.enum(["ok", "expired", "unknown"]);
export type AccountProfileCheckStatus = z.infer<typeof accountProfileCheckStatusSchema>;

export const accountProfileCheckSchema = z.object({
  id: nonEmptyString,
  accountId: nonEmptyString,
  checkedAt: nonEmptyString,
  status: accountProfileCheckStatusSchema,
  message: z.string()
});
export type AccountProfileCheck = z.infer<typeof accountProfileCheckSchema>;

export const loginPreviewSchema = z.object({
  imageDataUrl: nonEmptyString,
  capturedAt: nonEmptyString,
  pageUrl: z.string()
});
export type LoginPreview = z.infer<typeof loginPreviewSchema>;

export const accountDetailSchema = accountSchema.extend({
  persona: accountPersonaSchema.nullable(),
  latestCheck: accountProfileCheckSchema.nullable(),
  loginPreview: loginPreviewSchema.nullable().optional()
});
export type AccountDetail = z.infer<typeof accountDetailSchema>;

export const matrixJobStatusSchema = z.enum([
  "drafting",
  "scheduled",
  "running",
  "completed",
  "partial_failed",
  "failed"
]);
export type MatrixJobStatus = z.infer<typeof matrixJobStatusSchema>;

export const createMatrixJobSchema = z.object({
  topic: nonEmptyString,
  sourceBrief: optionalText,
  accountIds: z.array(nonEmptyString).min(1),
  imagePaths: z.array(z.string().trim().min(1)).default([]),
  windowStart: isoDateTimeSchema,
  windowEnd: isoDateTimeSchema
});
export type CreateMatrixJobInput = z.input<typeof createMatrixJobSchema>;

export const matrixJobSchema = createMatrixJobSchema.omit({ accountIds: true }).extend({
  id: nonEmptyString,
  status: matrixJobStatusSchema,
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type MatrixJob = z.infer<typeof matrixJobSchema>;

export const matrixReviewStatusSchema = z.enum(["not_required", "pending", "approved", "rejected", "expired"]);
export type MatrixReviewStatus = z.infer<typeof matrixReviewStatusSchema>;

export const matrixRunStatusSchema = z.enum(["queued", "running", "succeeded", "failed", "skipped"]);
export type MatrixRunStatus = z.infer<typeof matrixRunStatusSchema>;

export const matrixJobItemSchema = z.object({
  id: nonEmptyString,
  matrixJobId: nonEmptyString,
  accountId: nonEmptyString,
  draftId: nonEmptyString,
  plannedPublishAt: nonEmptyString,
  reviewStatus: matrixReviewStatusSchema,
  runStatus: matrixRunStatusSchema,
  attemptCount: z.number().int().min(0),
  lastAttemptAt: z.string().nullable(),
  errorMessage: z.string().nullable(),
  lastRunId: z.string().nullable(),
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type MatrixJobItem = z.infer<typeof matrixJobItemSchema>;

export const matrixJobItemSummarySchema = matrixJobItemSchema.extend({
  accountName: nonEmptyString,
  profileKey: nonEmptyString,
  publishMode: accountPublishModeSchema,
  selectedTitle: nonEmptyString,
  topic: nonEmptyString
});
export type MatrixJobItemSummary = z.infer<typeof matrixJobItemSummarySchema>;

export const matrixJobCreationResultSchema = z.object({
  job: matrixJobSchema,
  items: z.array(matrixJobItemSummarySchema)
});
export type MatrixJobCreationResult = z.infer<typeof matrixJobCreationResultSchema>;

export const reviewActionSchema = z.object({
  id: nonEmptyString,
  status: matrixReviewStatusSchema
});
export type ReviewAction = z.infer<typeof reviewActionSchema>;

export const matrixDashboardSchema = z.object({
  accounts: z.array(accountDetailSchema),
  jobs: z.array(matrixJobSchema),
  reviewQueue: z.array(matrixJobItemSummarySchema),
  runs: z.array(matrixJobItemSummarySchema)
});
export type MatrixDashboard = z.infer<typeof matrixDashboardSchema>;
