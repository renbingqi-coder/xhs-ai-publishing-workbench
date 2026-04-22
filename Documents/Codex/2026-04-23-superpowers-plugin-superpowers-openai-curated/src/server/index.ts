import { getConfig } from "./config";
import { createOpenAICompletionClient, generateNote } from "./ai/generator";
import { createDraftRepository } from "./drafts/draftRepository";
import { openDatabase } from "./db/connection";
import { createApp } from "./http/app";

const config = getConfig();
const db = openDatabase(config.databasePath);
const repo = createDraftRepository(db);
const completionClient = createOpenAICompletionClient(config);

const app = createApp({
  repo,
  generator: (input) => generateNote(input, completionClient),
  preparePublish: async (draftId) =>
    repo.createAutomationRun(draftId, "failed", "Publisher service is connected in Task 6")
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Workbench API listening on http://127.0.0.1:${config.port}`);
});
