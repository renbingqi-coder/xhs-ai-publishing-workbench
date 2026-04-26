import { z } from "zod";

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

export const hashtagSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.replace(/^#+/, "").trim())
  .pipe(z.string().min(1));

export const generatedNoteSchema = z.object({
  titleOptions: z.array(nonEmptyString).length(5),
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
  selectedTitle: nonEmptyString,
  titleOptions: z.array(nonEmptyString).length(5),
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

export const imageUploadResponseSchema = z.object({
  imagePaths: z.array(z.string().trim().min(1)).min(1)
});
export type ImageUploadResponse = z.infer<typeof imageUploadResponseSchema>;
