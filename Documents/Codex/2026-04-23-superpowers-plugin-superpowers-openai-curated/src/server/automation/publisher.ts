import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import type { Draft } from "../../shared/schemas";
import type { AppConfig } from "../config";
import type { createDraftRepository } from "../drafts/draftRepository";
import { creatorSelectors } from "./selectors";

type DraftRepository = ReturnType<typeof createDraftRepository>;

let publisherContextPromise: Promise<BrowserContext> | null = null;
let publisherContext: BrowserContext | null = null;

async function firstVisible(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const candidate = locator.nth(i);
      if (await candidate.isVisible()) {
        return candidate;
      }
    }
  }

  throw new Error(`Creator control not found: ${selectors.join(", ")}`);
}

async function firstExisting(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    if (count > 0) {
      return locator.nth(0);
    }
  }

  throw new Error(`Creator control not found: ${selectors.join(", ")}`);
}

async function hasVisible(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const candidate = locator.nth(i);
      if (await candidate.isVisible()) {
        return true;
      }
    }
  }

  return false;
}

async function waitForAnySelector(page: Page, selectors: string[], timeout = 300_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (await hasVisible(page, selectors)) {
      return;
    }
    await page.waitForTimeout(1_000);
  }

  throw new Error(`Creator page is not ready. Checked selectors: ${selectors.join(", ")}`);
}

function formatTags(tags: string[]) {
  return tags.map((tag) => `#${tag.replace(/^#+/, "").trim()}`).join(" ");
}

export async function fillCreatorPage(page: Page, draft: Draft) {
  const title = await firstVisible(page, creatorSelectors.title);
  await title.fill(draft.selectedTitle);

  const body = await firstVisible(page, creatorSelectors.body);
  await body.fill(draft.body);

  const tags = await firstVisible(page, creatorSelectors.tags);
  await tags.fill(formatTags(draft.hashtags));

  if (draft.imagePaths.length > 0) {
    const missing = draft.imagePaths.filter((imagePath) => !fs.existsSync(imagePath));
    if (missing.length > 0) {
      throw new Error(`Image file not found: ${missing.join(", ")}`);
    }
    const fileInput = await firstExisting(page, creatorSelectors.fileInput);
    await fileInput.setInputFiles(draft.imagePaths);
  }
}

export async function launchPublisherContext(config: AppConfig): Promise<BrowserContext> {
  if (publisherContext && !publisherContext.isClosed()) {
    return publisherContext;
  }
  publisherContext = null;

  if (!publisherContextPromise) {
    publisherContextPromise = (async () => {
      fs.mkdirSync(path.resolve(config.browserProfileDir), { recursive: true });
      const context = await chromium.launchPersistentContext(config.browserProfileDir, {
        headless: false,
        viewport: { width: 1440, height: 960 }
      });
      publisherContext = context;
      context.on("close", () => {
        publisherContext = null;
        publisherContextPromise = null;
      });
      return context;
    })().catch((error) => {
      publisherContext = null;
      throw error;
    }).finally(() => {
      publisherContextPromise = null;
    });
  }

  return publisherContextPromise;
}

export async function preparePublish(
  draftId: string,
  repo: DraftRepository,
  config: AppConfig
) {
  const draft = repo.getDraft(draftId);
  if (!draft) {
    throw new Error("Draft not found");
  }

  repo.createAutomationRun(draft.id, "started", "Opening creator center");
  const context = await launchPublisherContext(config);
  const page = context.pages()[0] ?? (await context.newPage());

  try {
    await page.goto(config.creatorUrl, { waitUntil: "domcontentloaded" });
    repo.createAutomationRun(draft.id, "waiting_login", "If login is required, complete it in the browser");
    await waitForAnySelector(page, [...creatorSelectors.title, ...creatorSelectors.body]);
    await fillCreatorPage(page, draft);
    repo.setDraftStatus(draft.id, "filled");
    return repo.createAutomationRun(draft.id, "filled", "Draft filled. Review the page before publishing.");
  } catch (error) {
    repo.setDraftStatus(draft.id, "failed");
    const message = error instanceof Error ? error.message : "Publisher failed";
    repo.createAutomationRun(draft.id, "failed", message);
    throw error;
  }
}
