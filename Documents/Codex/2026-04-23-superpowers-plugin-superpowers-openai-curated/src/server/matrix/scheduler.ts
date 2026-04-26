import type { createDraftRepository } from "../drafts/draftRepository";
import type { MatrixService } from "./service";

type DraftRepository = ReturnType<typeof createDraftRepository>;

type SchedulerDependencies = {
  repo: DraftRepository;
  matrixService: Pick<MatrixService, "syncJobStatus">;
  publishDraft: (draftId: string, profileKey?: string) => Promise<{ id: string }>;
  intervalMs: number;
};

export function createMatrixScheduler(deps: SchedulerDependencies) {
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  async function tick() {
    if (running) {
      return;
    }

    running = true;
    try {
      const dueItems = deps.repo
        .listDueMatrixItems(new Date().toISOString())
        .filter((item) => item.runStatus === "queued")
        .filter((item) => item.reviewStatus !== "pending" && item.reviewStatus !== "rejected" && item.reviewStatus !== "expired");
      const nextItem = dueItems[0];
      if (!nextItem) {
        return;
      }

      deps.repo.markMatrixItemRunState(nextItem.id, {
        runStatus: "running",
        attemptCount: nextItem.attemptCount + 1,
        lastAttemptAt: new Date().toISOString(),
        errorMessage: null
      });
      deps.matrixService.syncJobStatus(nextItem.matrixJobId);

      try {
        const run = await deps.publishDraft(nextItem.draftId, nextItem.profileKey);
        deps.repo.markMatrixItemRunState(nextItem.id, {
          runStatus: "succeeded",
          lastRunId: run.id,
          errorMessage: null
        });
      } catch (error) {
        deps.repo.markMatrixItemRunState(nextItem.id, {
          runStatus: "failed",
          errorMessage: error instanceof Error ? error.message : "Matrix publish failed"
        });
      }

      deps.matrixService.syncJobStatus(nextItem.matrixJobId);
    } finally {
      running = false;
    }
  }

  function start() {
    if (timer) {
      return;
    }
    timer = setInterval(() => {
      void tick();
    }, deps.intervalMs);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    start,
    stop,
    tick
  };
}
