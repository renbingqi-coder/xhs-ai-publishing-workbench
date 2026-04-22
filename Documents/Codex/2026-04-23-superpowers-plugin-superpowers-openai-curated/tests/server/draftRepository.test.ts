import Database from "better-sqlite3";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";
import { migrate } from "../../src/server/db/connection";

function createMemoryRepository() {
  const db = new Database(":memory:");
  migrate(db);
  return createDraftRepository(db);
}

const draftInput = {
  topic: "春天通勤包推荐",
  template: "auto" as const,
  selectedTitle: "通勤包这样选",
  titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
  body: "正文",
  hashtags: ["通勤", "包包推荐"],
  coverIdeas: ["封面建议"],
  factChecks: ["确认容量描述"],
  imagePaths: []
};

describe("draftRepository", () => {
  it("creates and reads a draft", () => {
    const repo = createMemoryRepository();

    const created = repo.createDraft(draftInput);
    const found = repo.getDraft(created.id);

    expect(found).toMatchObject({
      id: created.id,
      topic: draftInput.topic,
      selectedTitle: draftInput.selectedTitle,
      status: "draft"
    });
    expect(found?.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("updates a draft and marks status", () => {
    const repo = createMemoryRepository();
    const created = repo.createDraft(draftInput);

    const updated = repo.updateDraft(created.id, {
      ...draftInput,
      selectedTitle: "新的标题",
      imagePaths: ["/tmp/image.png"]
    });
    const marked = repo.setDraftStatus(created.id, "ready");

    expect(updated?.selectedTitle).toBe("新的标题");
    expect(marked?.status).toBe("ready");
    expect(marked?.imagePaths).toEqual(["/tmp/image.png"]);
  });

  it("creates automation run records", () => {
    const repo = createMemoryRepository();
    const draft = repo.createDraft(draftInput);

    const run = repo.createAutomationRun(draft.id, "started", "Opening creator center");
    const found = repo.getAutomationRun(run.id);

    expect(found).toMatchObject({
      id: run.id,
      draftId: draft.id,
      status: "started",
      message: "Opening creator center"
    });
  });
});
