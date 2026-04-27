import {
  accountDetailSchema,
  automationRunSchema,
  draftPublishAccountSchema,
  matrixJobCreationResultSchema,
  matrixJobSchema,
  matrixJobItemSummarySchema,
  saveAccountRequestSchema,
  type AccountDetail,
  draftSchema,
  generatedNoteSchema,
  imageUploadResponseSchema,
  type MatrixJobCreationResult,
  type MatrixJobItemSummary,
  type Draft,
  type AutomationRun,
  type GeneratedNote,
  type NoteTemplate,
  type SaveAccountRequest,
  type CreateMatrixJobInput,
  type UpsertDraftInput
} from "../shared/schemas";
import { z } from "zod";

async function parseJson<T>(response: Response, parser: { parse(value: unknown): T }) {
  const text = await response.text();
  let data: unknown;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : text || response.statusText || "Request failed";
    throw new Error(message);
  }

  if (data === undefined) {
    throw new Error("Invalid JSON response");
  }

  return parser.parse(data);
}

const defaultDevApiBaseUrl = "http://127.0.0.1:4317";
type ApiRuntimeEnv = {
  DEV: boolean;
  VITE_API_BASE_URL?: string;
};

export function resolveApiBaseUrl(
  env: ApiRuntimeEnv = import.meta.env,
  currentLocation: Pick<Location, "origin"> | URL | undefined = globalThis.location
) {
  const configuredBaseUrl = env.VITE_API_BASE_URL?.trim();
  if (configuredBaseUrl) {
    return configuredBaseUrl.replace(/\/$/, "");
  }

  if (env.DEV) {
    return defaultDevApiBaseUrl;
  }

  return currentLocation?.origin ?? "";
}

function apiUrl(path: string) {
  const baseUrl = resolveApiBaseUrl();
  return `${baseUrl}${path}`;
}

export async function generateDraft(topic: string, template: NoteTemplate): Promise<GeneratedNote> {
  const response = await fetch(apiUrl("/api/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, template })
  });
  return parseJson(response, generatedNoteSchema);
}

export async function saveDraft(input: UpsertDraftInput): Promise<Draft> {
  const response = await fetch(apiUrl("/api/drafts"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  return parseJson(response, draftSchema);
}

export async function preparePublish(draftId: string, accountId: string): Promise<AutomationRun> {
  const response = await fetch(apiUrl(`/api/drafts/${draftId}/prepare-publish`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draftPublishAccountSchema.parse({ accountId }))
  });
  return parseJson(response, automationRunSchema);
}

export async function publishDraft(draftId: string, accountId: string): Promise<AutomationRun> {
  const response = await fetch(apiUrl(`/api/drafts/${draftId}/publish`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draftPublishAccountSchema.parse({ accountId }))
  });
  return parseJson(response, automationRunSchema);
}

export async function uploadImages(files: File[]): Promise<string[]> {
  const body = new FormData();
  files.forEach((file) => body.append("images", file));

  const response = await fetch(apiUrl("/api/uploads/images"), {
    method: "POST",
    body
  });
  const parsed = await parseJson(response, imageUploadResponseSchema);
  return parsed.imagePaths;
}

const accountDetailListSchema = z.array(accountDetailSchema);
const matrixJobListSchema = z.array(matrixJobSchema);
const matrixJobItemSummaryListSchema = z.array(matrixJobItemSummarySchema);

export async function listAccounts(): Promise<AccountDetail[]> {
  const response = await fetch(apiUrl("/api/accounts"));
  return parseJson(response, accountDetailListSchema);
}

export async function createAccount(input: SaveAccountRequest): Promise<AccountDetail> {
  const response = await fetch(apiUrl("/api/accounts"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saveAccountRequestSchema.parse(input))
  });
  return parseJson(response, accountDetailSchema);
}

export async function openAccountLogin(accountId: string): Promise<AccountDetail> {
  const response = await fetch(apiUrl(`/api/accounts/${accountId}/open-login`), {
    method: "POST"
  });
  return parseJson(response, accountDetailSchema);
}

export async function checkAccountLogin(accountId: string): Promise<AccountDetail> {
  const response = await fetch(apiUrl(`/api/accounts/${accountId}/check-login`), {
    method: "POST"
  });
  return parseJson(response, accountDetailSchema);
}

export async function rebindAccountLogin(accountId: string): Promise<AccountDetail> {
  const response = await fetch(apiUrl(`/api/accounts/${accountId}/rebind-login`), {
    method: "POST"
  });
  return parseJson(response, accountDetailSchema);
}

export async function createMatrixJob(input: CreateMatrixJobInput): Promise<MatrixJobCreationResult> {
  const response = await fetch(apiUrl("/api/matrix-jobs"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  return parseJson(response, matrixJobCreationResultSchema);
}

export async function listMatrixJobs() {
  const response = await fetch(apiUrl("/api/matrix-jobs"));
  return parseJson(response, matrixJobListSchema);
}

export async function listMatrixReviewQueue(): Promise<MatrixJobItemSummary[]> {
  const response = await fetch(apiUrl("/api/matrix-review-queue"));
  return parseJson(response, matrixJobItemSummaryListSchema);
}

export async function listMatrixRuns(): Promise<MatrixJobItemSummary[]> {
  const response = await fetch(apiUrl("/api/matrix-runs"));
  return parseJson(response, matrixJobItemSummaryListSchema);
}

export async function approveMatrixItem(itemId: string): Promise<MatrixJobItemSummary> {
  const response = await fetch(apiUrl(`/api/matrix-items/${itemId}/approve`), { method: "POST" });
  return parseJson(response, matrixJobItemSummarySchema);
}
