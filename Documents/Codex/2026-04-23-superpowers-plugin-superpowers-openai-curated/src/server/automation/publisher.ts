import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page } from "playwright";
import type { Draft } from "../../shared/schemas";
import { normalizeXiaohongshuTitle } from "../../shared/title";
import type { AppConfig } from "../config";
import type { createDraftRepository } from "../drafts/draftRepository";
import { creatorSelectors } from "./selectors";

type DraftRepository = ReturnType<typeof createDraftRepository>;
type FillCreatorPageOptions = {
  publish?: boolean;
};

const publisherContextPromises = new Map<string, Promise<BrowserContext>>();
const publisherContexts = new Map<string, BrowserContext>();
let playwrightModulePromise: Promise<typeof import("playwright")> | null = null;

async function getPlaywright() {
  if (!playwrightModulePromise) {
    playwrightModulePromise = import("playwright").catch((error) => {
      playwrightModulePromise = null;
      const message = error instanceof Error ? error.message : "Unknown error";
      throw new Error(
        `Playwright is unavailable in this environment: ${message}. ` +
          "Install Playwright and its runtime dependencies before using browser automation."
      );
    });
  }

  return playwrightModulePromise;
}

async function firstVisible(page: Page, selectors: string[]) {
  const viewport = page.viewportSize();
  let fallback: ReturnType<Page["locator"]> | null = null;

  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const candidate = locator.nth(i);
      if (await candidate.isVisible()) {
        fallback ??= candidate;

        const box = await candidate.boundingBox();
        if (!viewport || !box) {
          return candidate;
        }

        const intersectsViewport =
          box.width > 0 &&
          box.height > 0 &&
          box.x + box.width > 0 &&
          box.y + box.height > 0 &&
          box.x < viewport.width &&
          box.y < viewport.height;

        if (intersectsViewport) {
          return candidate;
        }
      }
    }
  }

  if (fallback) {
    return fallback;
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

async function firstPreferredFileInput(page: Page, selectors: string[]) {
  let visibleImageInput: ReturnType<Page["locator"]> | null = null;
  let imageInput: ReturnType<Page["locator"]> | null = null;
  let visibleInput: ReturnType<Page["locator"]> | null = null;
  let fallbackInput: ReturnType<Page["locator"]> | null = null;

  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const candidate = locator.nth(i);
      const accept = (await candidate.getAttribute("accept"))?.toLowerCase() ?? "";
      const visible = await candidate.isVisible();
      const acceptsImage = accept.includes("image");

      if (!fallbackInput) {
        fallbackInput = candidate;
      }
      if (visible && !visibleInput) {
        visibleInput = candidate;
      }
      if (acceptsImage && !imageInput) {
        imageInput = candidate;
      }
      if (acceptsImage && visible) {
        visibleImageInput = candidate;
        break;
      }
    }

    if (visibleImageInput) {
      break;
    }
  }

  return visibleImageInput ?? imageInput ?? visibleInput ?? fallbackInput ?? firstExisting(page, selectors);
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

async function firstVisibleWithExactText(page: Page, selectors: string[], expectedText: string) {
  const normalizedExpectedText = expectedText.trim();

  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const candidate = locator.nth(i);
      if (!(await candidate.isVisible())) {
        continue;
      }

      const text = (await candidate.innerText().catch(() => "")).trim();
      if (text === normalizedExpectedText) {
        return candidate;
      }
    }
  }

  throw new Error(`Creator control not found: exact text "${normalizedExpectedText}" in ${selectors.join(", ")}`);
}

async function hasVisibleWithExactText(page: Page, selectors: string[], expectedText: string) {
  try {
    await firstVisibleWithExactText(page, selectors, expectedText);
    return true;
  } catch {
    return false;
  }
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

function buildPublishDescription(draft: Draft) {
  const body = draft.body.trim();
  const tags = formatTags(draft.hashtags);
  const combined = tags && !body.includes(tags) ? `${body}\n\n${tags}` : body;
  return combined.length <= 1000 ? combined : combined.slice(0, 1000);
}

function getPublishTitle(draft: Draft) {
  return normalizeXiaohongshuTitle(draft.selectedTitle);
}

async function captureFailureArtifacts(page: Page | null, draftId: string, config: AppConfig) {
  if (!page || page.isClosed()) {
    return null;
  }

  try {
    fs.mkdirSync(config.debugDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const baseName = `${timestamp}-${draftId}`;
    const screenshotPath = path.join(config.debugDir, `${baseName}.png`);
    const textPath = path.join(config.debugDir, `${baseName}.txt`);
    const url = page.url();
    const text = await page.locator("body").innerText().catch(() => "innerText unavailable");

    await page.screenshot({ path: screenshotPath, fullPage: false }).catch(() => {});
    fs.writeFileSync(textPath, `URL: ${url}\n\n${text}`);

    return { screenshotPath, textPath, url };
  } catch {
    return null;
  }
}

async function waitForEditor(page: Page) {
  await waitForAnySelector(page, [...creatorSelectors.title, ...creatorSelectors.body], 30_000);
}

async function waitForImageUploadsToFinish(page: Page, timeout = 120_000) {
  const startedAt = Date.now();
  let sawUploadingIndicator = false;

  while (Date.now() - startedAt < timeout) {
    const uploading = await hasVisible(page, creatorSelectors.imageUploading);
    sawUploadingIndicator ||= uploading;

    if (!uploading) {
      if (!sawUploadingIndicator) {
        return;
      }
      return;
    }

    await page.waitForTimeout(500);
  }

  throw new Error("Timed out waiting for image upload to finish");
}

async function waitForEnabled(page: Page, selectors: string[], timeout = 30_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const control = await firstVisible(page, selectors);
    if (await control.isEnabled()) {
      return control;
    }
    await page.waitForTimeout(500);
  }

  throw new Error(`Creator control is disabled: ${selectors.join(", ")}`);
}

async function waitForEnabledWithExactText(page: Page, selectors: string[], expectedText: string, timeout = 30_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    const control = await firstVisibleWithExactText(page, selectors, expectedText);
    if (await control.isEnabled()) {
      return control;
    }
    await page.waitForTimeout(500);
  }

  throw new Error(`Creator control is disabled: exact text "${expectedText}" in ${selectors.join(", ")}`);
}

async function dismissTransientComposerUi(page: Page) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(200);
}

async function waitForPublishCompletion(page: Page, timeout = 60_000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeout) {
    if (page.url().includes("/publish/success")) {
      return true;
    }

    if (await hasVisible(page, creatorSelectors.publishSuccess)) {
      return true;
    }

    await page.waitForTimeout(500);
  }

  return false;
}

async function ensureEditorReady(page: Page, draft: Draft) {
  if (draft.imagePaths.length > 0) {
    const missing = draft.imagePaths.filter((imagePath) => !fs.existsSync(imagePath));
    if (missing.length > 0) {
      throw new Error(`Image file not found: ${missing.join(", ")}`);
    }

    if (await hasVisible(page, creatorSelectors.imageMode)) {
      const imageTab = await firstVisible(page, creatorSelectors.imageMode);
      await imageTab.click({ force: true });
    }

    const fileInput = await firstPreferredFileInput(page, creatorSelectors.fileInput);
    await fileInput.setInputFiles(draft.imagePaths);
    await waitForEditor(page);
    return "standard";
  }

  if (await hasVisible(page, [...creatorSelectors.title, ...creatorSelectors.body])) {
    return "long-form";
  }

  const longFormTab = await firstVisible(page, creatorSelectors.longFormMode);
  await longFormTab.click({ force: true });
  if (!(await hasVisible(page, [...creatorSelectors.title, ...creatorSelectors.body])) &&
    (await hasVisible(page, creatorSelectors.longFormCreate))) {
    const createButton = await firstVisible(page, creatorSelectors.longFormCreate);
    await createButton.click({ force: true });
  }
  await waitForEditor(page);
  return "long-form";
}

async function advanceLongFormToPublishPage(page: Page, draft: Draft) {
  const formatButton = await waitForEnabled(page, creatorSelectors.longFormFormat);
  await formatButton.click({ force: true });

  await waitForAnySelector(page, [...creatorSelectors.longFormNextStep, ...creatorSelectors.publishButton], 60_000);

  if (!(await hasVisibleWithExactText(page, creatorSelectors.publishButton, "发布"))) {
    const nextStepButton = await waitForEnabled(page, creatorSelectors.longFormNextStep, 60_000);
    await nextStepButton.click({ force: true });
    await waitForAnySelector(page, [...creatorSelectors.publishTitle, ...creatorSelectors.publishBody], 60_000);
  }

  const publishTitle = await firstVisible(page, creatorSelectors.publishTitle);
  await publishTitle.fill(getPublishTitle(draft));

  const publishBody = await firstVisible(page, creatorSelectors.publishBody).catch(async () => {
    if (!(await hasVisibleWithExactText(page, creatorSelectors.publishButton, "发布"))) {
      throw new Error(`Creator control not found: ${creatorSelectors.publishBody.join(", ")}`);
    }
    return firstVisible(page, creatorSelectors.body);
  });
  await publishBody.fill(buildPublishDescription(draft));
}

async function clickPublishAndWaitForSuccess(page: Page) {
  await dismissTransientComposerUi(page);

  let publishButton = await waitForEnabledWithExactText(page, creatorSelectors.publishButton, "发布", 60_000);
  await publishButton.click({ force: true });

  if (await waitForPublishCompletion(page, 8_000)) {
    return;
  }

  if (await hasVisibleWithExactText(page, creatorSelectors.publishButton, "发布")) {
    await dismissTransientComposerUi(page);
    publishButton = await waitForEnabledWithExactText(page, creatorSelectors.publishButton, "发布", 15_000);
    await publishButton.click({ force: true });
  }

  const published = await waitForPublishCompletion(page, 60_000);
  if (!published) {
    throw new Error(`Publish did not complete after clicking 发布 | url=${page.url()}`);
  }
}

export async function fillCreatorPage(page: Page, draft: Draft, options: FillCreatorPageOptions = {}) {
  const editorMode = await ensureEditorReady(page, draft);
  const publishTitle = getPublishTitle(draft);

  const title = await firstVisible(page, creatorSelectors.title);
  await title.fill(publishTitle);

  const body = await firstVisible(page, creatorSelectors.body);
  await body.fill(draft.body);

  if (await hasVisible(page, creatorSelectors.tags)) {
    const tags = await firstVisible(page, creatorSelectors.tags);
    await tags.fill(formatTags(draft.hashtags));
  }

  if (options.publish) {
    if (editorMode === "standard" && draft.imagePaths.length > 0) {
      await waitForImageUploadsToFinish(page);
    }
    if (editorMode === "long-form") {
      await advanceLongFormToPublishPage(page, draft);
    }
    await clickPublishAndWaitForSuccess(page);
  }
}

export function resolveBrowserProfileDir(config: AppConfig, profileKey?: string) {
  if (!profileKey) {
    return path.resolve(config.browserProfileDir);
  }

  return path.resolve(config.browserProfileRootDir ?? config.browserProfileDir, profileKey);
}

export async function launchPublisherContext(config: AppConfig, profileKey?: string): Promise<BrowserContext> {
  const profileDir = resolveBrowserProfileDir(config, profileKey);
  const existing = publisherContexts.get(profileDir);
  if (existing && !existing.isClosed()) {
    return existing;
  }
  publisherContexts.delete(profileDir);

  if (!publisherContextPromises.has(profileDir)) {
    const contextPromise = (async () => {
      const { chromium } = await getPlaywright();
      fs.mkdirSync(profileDir, { recursive: true });
      const context = await chromium.launchPersistentContext(profileDir, {
        headless: config.browserHeadless ?? false,
        viewport: { width: 1440, height: 960 }
      });
      publisherContexts.set(profileDir, context);
      context.on("close", () => {
        publisherContexts.delete(profileDir);
        publisherContextPromises.delete(profileDir);
      });
      return context;
    })().catch((error) => {
      publisherContexts.delete(profileDir);
      throw error;
    }).finally(() => {
      publisherContextPromises.delete(profileDir);
    });

    publisherContextPromises.set(profileDir, contextPromise);
  }

  return publisherContextPromises.get(profileDir) as Promise<BrowserContext>;
}

export async function closePublisherContext(config: AppConfig, profileKey?: string) {
  const profileDir = resolveBrowserProfileDir(config, profileKey);
  const pending = publisherContextPromises.get(profileDir);
  const existing = publisherContexts.get(profileDir) ?? (pending ? await pending.catch(() => null) : null);

  if (existing && !existing.isClosed()) {
    await existing.close();
  }

  publisherContexts.delete(profileDir);
  publisherContextPromises.delete(profileDir);
}

export async function preparePublish(
  draftId: string,
  repo: DraftRepository,
  config: AppConfig,
  profileKey?: string
) {
  const draft = repo.getDraft(draftId);
  if (!draft) {
    throw new Error("Draft not found");
  }

  repo.createAutomationRun(draft.id, "started", "Opening creator center");
  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    context = await launchPublisherContext(config, profileKey);
    page = await context.newPage();

    await page.goto(config.creatorUrl, { waitUntil: "domcontentloaded" });
    repo.createAutomationRun(draft.id, "waiting_login", "If login is required, complete it in the browser");
    await waitForAnySelector(page, [
      ...creatorSelectors.title,
      ...creatorSelectors.body,
      ...creatorSelectors.fileInput,
      ...creatorSelectors.longFormMode
    ]);
    await fillCreatorPage(page, draft);
    repo.setDraftStatus(draft.id, "filled");
    return repo.createAutomationRun(draft.id, "filled", "Draft filled. Review the page before publishing.");
  } catch (error) {
    repo.setDraftStatus(draft.id, "failed");
    const debugArtifacts = await captureFailureArtifacts(page, draft.id, config);
    const baseMessage = error instanceof Error ? error.message : "Publisher failed";
    const message = debugArtifacts
      ? `${baseMessage} | url=${debugArtifacts.url} | debug=${debugArtifacts.textPath}`
      : baseMessage;
    repo.createAutomationRun(draft.id, "failed", message);
    throw error;
  }
}

export async function publishDraft(
  draftId: string,
  repo: DraftRepository,
  config: AppConfig,
  profileKey?: string
) {
  const draft = repo.getDraft(draftId);
  if (!draft) {
    throw new Error("Draft not found");
  }

  repo.createAutomationRun(draft.id, "started", "开始自动发布");
  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    context = await launchPublisherContext(config, profileKey);
    page = await context.newPage();

    await page.goto(config.creatorUrl, { waitUntil: "domcontentloaded" });
    repo.createAutomationRun(draft.id, "waiting_login", "If login is required, complete it in the browser");
    await waitForAnySelector(page, [
      ...creatorSelectors.title,
      ...creatorSelectors.body,
      ...creatorSelectors.fileInput,
      ...creatorSelectors.longFormMode
    ]);
    await fillCreatorPage(page, draft, { publish: true });
    repo.setDraftStatus(draft.id, "published");
    return repo.createAutomationRun(draft.id, "published", "发布成功");
  } catch (error) {
    repo.setDraftStatus(draft.id, "failed");
    const debugArtifacts = await captureFailureArtifacts(page, draft.id, config);
    const baseMessage = error instanceof Error ? error.message : "Publisher failed";
    const message = debugArtifacts
      ? `${baseMessage} | url=${debugArtifacts.url} | debug=${debugArtifacts.textPath}`
      : baseMessage;
    repo.createAutomationRun(draft.id, "failed", message);
    throw error;
  }
}
