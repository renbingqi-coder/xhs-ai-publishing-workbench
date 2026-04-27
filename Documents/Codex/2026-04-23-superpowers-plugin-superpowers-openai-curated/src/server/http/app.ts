import cors from "cors";
import express from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  accountStatusSchema,
  createMatrixJobSchema,
  draftPublishAccountSchema,
  upsertAccountPersonaSchema,
  upsertAccountSchema,
  imageUploadResponseSchema,
  templateSchema,
  upsertDraftSchema,
  type GeneratedNote
} from "../../shared/schemas";
import type { createDraftRepository } from "../drafts/draftRepository";

type DraftRepository = ReturnType<typeof createDraftRepository>;

export type AppDependencies = {
  frontendDistDir?: string;
  repo: DraftRepository;
  generator: (input: { topic: string; template: z.infer<typeof templateSchema> }) => Promise<GeneratedNote>;
  preparePublish: (draftId: string, profileKey?: string) => Promise<unknown>;
  publishDraft: (draftId: string, profileKey?: string) => Promise<unknown>;
  createMatrixJob: (input: z.infer<typeof createMatrixJobSchema>) => Promise<unknown>;
  listMatrixJobItems: (matrixJobId: string) => unknown;
  listMatrixReviewQueue: () => unknown;
  openAccountLogin: (accountId: string) => Promise<unknown>;
  approveMatrixItem: (itemId: string) => unknown;
  rejectMatrixItem: (itemId: string) => unknown;
  retryMatrixItem: (itemId: string) => unknown;
  listMatrixRuns: () => unknown;
  checkAccountLogin: (accountId: string) => Promise<unknown>;
  rebindAccountLogin: (accountId: string) => Promise<unknown>;
  uploadImages: (files: Express.Multer.File[]) => Promise<string[]> | string[];
};

const generateRequestSchema = z.object({
  topic: z.string().trim().min(1),
  template: templateSchema.default("auto")
});

const saveAccountRequestSchema = upsertAccountSchema.extend({
  status: accountStatusSchema.optional(),
  persona: upsertAccountPersonaSchema
});

function resolveSinglePublishAccount(
  repo: DraftRepository,
  accountId: string
):
  | { ok: true; profileKey: string }
  | { ok: false; statusCode: number; message: string } {
  const account = repo.getAccount(accountId);
  if (!account) {
    return { ok: false, statusCode: 404, message: "Account not found" };
  }

  if (account.status === "paused") {
    return { ok: false, statusCode: 409, message: "所选账号已暂停，请先恢复后再发布" };
  }

  if (account.status === "login_expired") {
    return { ok: false, statusCode: 409, message: "所选账号登录已失效，请先重新绑定登录态" };
  }

  return { ok: true, profileKey: account.profileKey };
}

export function createApp(deps: AppDependencies) {
  const app = express();
  const upload = multer({ storage: multer.memoryStorage() });
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }

        const isLocalDevOrigin = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
        callback(isLocalDevOrigin ? null : new Error("Origin not allowed"), isLocalDevOrigin);
      }
    })
  );
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/generate", async (req, res, next) => {
    try {
      const input = generateRequestSchema.parse(req.body);
      const note = await deps.generator(input);
      res.json(note);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/drafts", (_req, res) => {
    res.json(deps.repo.listDrafts());
  });

  app.get("/api/drafts/:id", (req, res) => {
    const draft = deps.repo.getDraft(req.params.id);
    if (!draft) {
      res.status(404).json({ error: "Draft not found" });
      return;
    }
    res.json(draft);
  });

  app.get("/api/accounts", (_req, res) => {
    const accounts = deps.repo.listAccounts().map((account) => ({
      ...account,
      persona: deps.repo.getAccountPersona(account.id),
      latestCheck: deps.repo.listAccountProfileChecks(account.id)[0] ?? null
    }));
    res.json(accounts);
  });

  app.post("/api/accounts", (req, res, next) => {
    try {
      const parsed = saveAccountRequestSchema.parse(req.body);
      const account = deps.repo.createAccount(parsed);
      const persona = deps.repo.upsertAccountPersona(account.id, parsed.persona);
      res.status(201).json({
        ...account,
        persona,
        latestCheck: null
      });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/accounts/:id", (req, res, next) => {
    try {
      const parsed = saveAccountRequestSchema.parse(req.body);
      const account = deps.repo.updateAccount(req.params.id, parsed);
      if (!account) {
        res.status(404).json({ error: "Account not found" });
        return;
      }
      const persona = deps.repo.upsertAccountPersona(account.id, parsed.persona);
      res.json({
        ...account,
        persona,
        latestCheck: deps.repo.listAccountProfileChecks(account.id)[0] ?? null
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/accounts/:id/check-login", async (req, res, next) => {
    try {
      if (!deps.repo.getAccount(req.params.id)) {
        res.status(404).json({ error: "Account not found" });
        return;
      }
      const result = await deps.checkAccountLogin(req.params.id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/accounts/:id/open-login", async (req, res, next) => {
    try {
      if (!deps.repo.getAccount(req.params.id)) {
        res.status(404).json({ error: "Account not found" });
        return;
      }
      const result = await deps.openAccountLogin(req.params.id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/accounts/:id/rebind-login", async (req, res, next) => {
    try {
      if (!deps.repo.getAccount(req.params.id)) {
        res.status(404).json({ error: "Account not found" });
        return;
      }
      const result = await deps.rebindAccountLogin(req.params.id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/uploads/images", upload.array("images"), async (req, res, next) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length === 0) {
        res.status(400).json({ error: "At least one image is required" });
        return;
      }

      const imagePaths = await deps.uploadImages(files);
      res.json(imageUploadResponseSchema.parse({ imagePaths }));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/drafts", (req, res, next) => {
    try {
      const draft = deps.repo.createDraft(upsertDraftSchema.parse(req.body));
      res.status(201).json(draft);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/drafts/:id", (req, res, next) => {
    try {
      const draft = deps.repo.updateDraft(req.params.id, upsertDraftSchema.parse(req.body));
      if (!draft) {
        res.status(404).json({ error: "Draft not found" });
        return;
      }
      res.json(draft);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/drafts/:id/prepare-publish", async (req, res, next) => {
    try {
      if (!deps.repo.getDraft(req.params.id)) {
        res.status(404).json({ error: "Draft not found" });
        return;
      }
      const parsed = draftPublishAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "请先选择发布账号" });
        return;
      }

      const resolvedAccount = resolveSinglePublishAccount(deps.repo, parsed.data.accountId);
      if (!resolvedAccount.ok) {
        res.status(resolvedAccount.statusCode).json({ error: resolvedAccount.message });
        return;
      }

      const run = await deps.preparePublish(req.params.id, resolvedAccount.profileKey);
      res.status(202).json(run);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/drafts/:id/publish", async (req, res, next) => {
    try {
      if (!deps.repo.getDraft(req.params.id)) {
        res.status(404).json({ error: "Draft not found" });
        return;
      }
      const parsed = draftPublishAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "请先选择发布账号" });
        return;
      }

      const resolvedAccount = resolveSinglePublishAccount(deps.repo, parsed.data.accountId);
      if (!resolvedAccount.ok) {
        res.status(resolvedAccount.statusCode).json({ error: resolvedAccount.message });
        return;
      }

      const run = await deps.publishDraft(req.params.id, resolvedAccount.profileKey);
      res.status(202).json(run);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/automation-runs/:id", (req, res) => {
    const run = deps.repo.getAutomationRun(req.params.id);
    if (!run) {
      res.status(404).json({ error: "Automation run not found" });
      return;
    }
    res.json(run);
  });

  app.get("/api/matrix-jobs", (_req, res) => {
    res.json(deps.repo.listMatrixJobs());
  });

  app.post("/api/matrix-jobs", async (req, res, next) => {
    try {
      const result = await deps.createMatrixJob(createMatrixJobSchema.parse(req.body));
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/matrix-jobs/:id/items", (req, res) => {
    const job = deps.repo.getMatrixJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: "Matrix job not found" });
      return;
    }
    res.json(deps.listMatrixJobItems(req.params.id));
  });

  app.get("/api/matrix-review-queue", (_req, res) => {
    res.json(deps.listMatrixReviewQueue());
  });

  app.post("/api/matrix-items/:id/approve", (req, res) => {
    res.json(deps.approveMatrixItem(req.params.id));
  });

  app.post("/api/matrix-items/:id/reject", (req, res) => {
    res.json(deps.rejectMatrixItem(req.params.id));
  });

  app.post("/api/matrix-items/:id/retry", (req, res) => {
    res.json(deps.retryMatrixItem(req.params.id));
  });

  app.get("/api/matrix-runs", (_req, res) => {
    res.json(deps.listMatrixRuns());
  });

  if (deps.frontendDistDir && fs.existsSync(path.join(deps.frontendDistDir, "index.html"))) {
    app.use(express.static(deps.frontendDistDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(deps.frontendDistDir!, "index.html"));
    });
  }

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: error.flatten() });
      return;
    }
    const message = error instanceof Error ? error.message : "Unexpected error";
    res.status(500).json({ error: message });
  });

  return app;
}
