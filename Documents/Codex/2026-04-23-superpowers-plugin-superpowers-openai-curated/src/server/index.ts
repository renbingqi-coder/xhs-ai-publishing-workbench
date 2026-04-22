import { getConfig } from "./config";
import { createOpenAICompletionClient, generateNote } from "./ai/generator";
import { preparePublish } from "./automation/publisher";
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
  preparePublish: (draftId) => preparePublish(draftId, repo, config)
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Workbench API listening on http://127.0.0.1:${config.port}`);
});
