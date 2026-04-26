import {
  type Account,
  type Draft,
  type MatrixDashboard,
  type MatrixJob,
  type MatrixJobItemSummary,
  type CreateMatrixJobInput,
  createMatrixJobSchema
} from "../../shared/schemas";
import type { createDraftRepository } from "../drafts/draftRepository";
import type { CompletionClient } from "../ai/generator";
import { generateMatrixNote } from "../ai/generator";

type DraftRepository = ReturnType<typeof createDraftRepository>;

export type MatrixService = ReturnType<typeof createMatrixService>;

function addMilliseconds(iso: string, offsetMs: number) {
  return new Date(new Date(iso).getTime() + offsetMs).toISOString();
}

export function planPublishTimes(windowStart: string, windowEnd: string, count: number) {
  if (count <= 0) {
    return [];
  }

  const start = new Date(windowStart).getTime();
  const end = new Date(windowEnd).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error("Invalid matrix publish window");
  }

  if (count === 1) {
    return [new Date(start).toISOString()];
  }

  const step = Math.max(1, Math.floor((end - start) / count));
  return Array.from({ length: count }, (_, index) => addMilliseconds(windowStart, step * index));
}

function deriveJobStatus(items: MatrixJobItemSummary[]): MatrixJob["status"] {
  if (items.length === 0) {
    return "drafting";
  }

  const runStatuses = items.map((item) => item.runStatus);
  if (runStatuses.some((status) => status === "running")) {
    return "running";
  }

  const terminalStatuses = new Set(["succeeded", "failed", "skipped"]);
  const allTerminal = runStatuses.every((status) => terminalStatuses.has(status));
  const failedCount = runStatuses.filter((status) => status === "failed").length;

  if (!allTerminal) {
    return "scheduled";
  }

  if (failedCount === items.length) {
    return "failed";
  }

  if (failedCount > 0) {
    return "partial_failed";
  }

  return "completed";
}

function buildDraftInput(topic: string, note: Awaited<ReturnType<typeof generateMatrixNote>>, imagePaths: string[]): Omit<Draft, "id" | "status" | "createdAt" | "updatedAt"> {
  return {
    topic,
    template: note.template,
    selectedTitle: note.titleOptions[0],
    titleOptions: note.titleOptions,
    body: note.body,
    hashtags: note.hashtags,
    coverIdeas: note.coverIdeas,
    factChecks: note.factChecks,
    imagePaths
  };
}

function buildRuns(repo: DraftRepository) {
  return repo
    .listMatrixJobs()
    .flatMap((job) => repo.listMatrixJobItems(job.id))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function loadAccountBundle(repo: DraftRepository, accountId: string) {
  const account = repo.getAccount(accountId);
  if (!account) {
    throw new Error(`Account not found: ${accountId}`);
  }
  const persona = repo.getAccountPersona(accountId);
  if (!persona) {
    throw new Error(`Account persona not found: ${account.name}`);
  }
  return { account, persona };
}

export function createMatrixService(repo: DraftRepository, client: CompletionClient) {
  async function createJob(input: CreateMatrixJobInput) {
    const parsed = createMatrixJobSchema.parse(input);
    const accountBundles = parsed.accountIds.map((accountId) => loadAccountBundle(repo, accountId));
    const job = repo.createMatrixJob({
      topic: parsed.topic,
      sourceBrief: parsed.sourceBrief,
      imagePaths: parsed.imagePaths,
      windowStart: parsed.windowStart,
      windowEnd: parsed.windowEnd
    });

    const plannedTimes = planPublishTimes(parsed.windowStart, parsed.windowEnd, accountBundles.length);
    const createdItems: MatrixJobItemSummary[] = [];

    for (const [index, bundle] of accountBundles.entries()) {
      const note = await generateMatrixNote(
        {
          topic: parsed.topic,
          template: "auto",
          sourceBrief: parsed.sourceBrief,
          imagePaths: parsed.imagePaths,
          persona: {
            tone: bundle.persona.tone,
            audience: bundle.persona.audience,
            styleRules: bundle.persona.styleRules,
            bannedPhrases: bundle.persona.bannedPhrases,
            tagPreferences: bundle.persona.tagPreferences,
            promptTemplate: bundle.persona.promptTemplate
          }
        },
        client
      );

      const draft = repo.createDraft(buildDraftInput(parsed.topic, note, parsed.imagePaths));
      repo.setDraftStatus(draft.id, "ready");
      repo.createMatrixJobItem({
        matrixJobId: job.id,
        accountId: bundle.account.id,
        draftId: draft.id,
        plannedPublishAt: plannedTimes[index],
        reviewStatus: bundle.account.publishMode === "review" ? "pending" : "not_required",
        runStatus: "queued"
      });
    }

    repo.setMatrixJobStatus(job.id, "scheduled");
    createdItems.push(...repo.listMatrixJobItems(job.id));
    return { job: repo.getMatrixJob(job.id) as MatrixJob, items: createdItems };
  }

  function approveItem(itemId: string) {
    const updated = repo.approveMatrixItem(itemId);
    if (!updated) {
      throw new Error("Matrix item not found");
    }
    return updated;
  }

  function rejectItem(itemId: string) {
    const updated = repo.rejectMatrixItem(itemId);
    if (!updated) {
      throw new Error("Matrix item not found");
    }
    return updated;
  }

  function retryItem(itemId: string) {
    const current = repo.getMatrixJobItem(itemId);
    if (!current) {
      throw new Error("Matrix item not found");
    }
    const updated = repo.markMatrixItemRunState(itemId, {
      runStatus: "queued",
      reviewStatus: current.reviewStatus === "rejected" ? "pending" : current.reviewStatus,
      errorMessage: null
    });
    if (!updated) {
      throw new Error("Matrix item not found");
    }
    return updated;
  }

  function syncJobStatus(matrixJobId: string) {
    const items = repo.listMatrixJobItems(matrixJobId);
    const status = deriveJobStatus(items);
    repo.setMatrixJobStatus(matrixJobId, status);
    return status;
  }

  function listDashboard(): MatrixDashboard {
    return {
      accounts: repo.listAccounts().map((account) => ({
        ...account,
        persona: repo.getAccountPersona(account.id),
        latestCheck: repo.listAccountProfileChecks(account.id)[0] ?? null
      })),
      jobs: repo.listMatrixJobs(),
      reviewQueue: repo.listReviewQueue(),
      runs: buildRuns(repo)
    };
  }

  function listJobItems(matrixJobId: string) {
    return repo.listMatrixJobItems(matrixJobId);
  }

  return {
    createJob,
    approveItem,
    rejectItem,
    retryItem,
    syncJobStatus,
    listDashboard,
    listJobItems
  };
}
