import cors from "cors";
import express from "express";
import multer from "multer";
import { z } from "zod";
import {
  imageUploadResponseSchema,
  templateSchema,
  upsertDraftSchema,
  type GeneratedNote
} from "../../shared/schemas";
import type { createDraftRepository } from "../drafts/draftRepository";

type DraftRepository = ReturnType<typeof createDraftRepository>;

export type AppDependencies = {
  repo: DraftRepository;
  generator: (input: { topic: string; template: z.infer<typeof templateSchema> }) => Promise<GeneratedNote>;
  preparePublish: (draftId: string) => Promise<unknown>;
  publishDraft: (draftId: string) => Promise<unknown>;
  uploadImages: (files: Express.Multer.File[]) => Promise<string[]> | string[];
};

const generateRequestSchema = z.object({
  topic: z.string().trim().min(1),
  template: templateSchema.default("auto")
});

export function createApp(deps: AppDependencies) {
  const app = express();
  const upload = multer({ storage: multer.memoryStorage() });
  app.use(cors({ origin: ["http://127.0.0.1:5173", "http://localhost:5173"] }));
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
      const run = await deps.preparePublish(req.params.id);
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
      const run = await deps.publishDraft(req.params.id);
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
