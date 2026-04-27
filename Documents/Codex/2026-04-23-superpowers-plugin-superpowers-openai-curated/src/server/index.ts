import { getConfig } from "./config";
import { createOpenAICompletionClient, generateNote } from "./ai/generator";
import { createAccountLoginManager } from "./accounts/loginManager";
import { preparePublish, publishDraft } from "./automation/publisher";
import { createDraftRepository } from "./drafts/draftRepository";
import { openDatabase } from "./db/connection";
import { createApp } from "./http/app";
import { createMatrixScheduler } from "./matrix/scheduler";
import { createMatrixService } from "./matrix/service";
import { createImageUploadStore } from "./uploads/imageUploadStore";

const config = getConfig();
const db = openDatabase(config.databasePath);
const repo = createDraftRepository(db);
const completionClient = createOpenAICompletionClient(config);
const imageUploadStore = createImageUploadStore({ uploadsDir: config.uploadsDir });
const matrixService = createMatrixService(repo, completionClient);
const accountLoginManager = createAccountLoginManager(repo, config);
const matrixScheduler = createMatrixScheduler({
  repo,
  matrixService,
  publishDraft: (draftId, profileKey) => publishDraft(draftId, repo, config, profileKey),
  intervalMs: config.matrixSchedulerIntervalMs
});

const app = createApp({
  frontendDistDir: config.frontendDistDir,
  repo,
  generator: (input) => generateNote(input, completionClient),
  preparePublish: (draftId, profileKey) => preparePublish(draftId, repo, config, profileKey),
  publishDraft: (draftId, profileKey) => publishDraft(draftId, repo, config, profileKey),
  createMatrixJob: (input) => matrixService.createJob(input),
  listMatrixJobItems: (matrixJobId) => matrixService.listJobItems(matrixJobId),
  listMatrixReviewQueue: () => matrixService.listDashboard().reviewQueue,
  approveMatrixItem: (itemId) => matrixService.approveItem(itemId),
  rejectMatrixItem: (itemId) => matrixService.rejectItem(itemId),
  retryMatrixItem: (itemId) => matrixService.retryItem(itemId),
  listMatrixRuns: () => matrixService.listDashboard().runs,
  openAccountLogin: (accountId) => accountLoginManager.openLogin(accountId),
  checkAccountLogin: (accountId) => accountLoginManager.checkLogin(accountId),
  rebindAccountLogin: (accountId) => accountLoginManager.rebindLogin(accountId),
  uploadImages: (files) => imageUploadStore.saveImages(files)
});

app.listen(config.port, config.host, () => {
  console.log(`Workbench API listening on http://${config.host}:${config.port}`);
});

matrixScheduler.start();
