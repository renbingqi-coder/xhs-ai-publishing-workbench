import Database from "better-sqlite3";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";
import { migrate } from "../../src/server/db/connection";

function createMemoryRepository() {
  const db = new Database(":memory:");
  migrate(db);
  return createDraftRepository(db);
}

function createMemoryStore() {
  const db = new Database(":memory:");
  migrate(db);
  return { db, repository: createDraftRepository(db) };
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

  it("returns null when draft is missing", () => {
    const repo = createMemoryRepository();
    expect(repo.getDraft("missing")).toBeNull();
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

  it("returns null when updating missing draft", () => {
    const repo = createMemoryRepository();
    expect(
      repo.updateDraft("missing", {
        ...draftInput,
        selectedTitle: "新的标题"
      })
    ).toBeNull();
  });

  it("returns null when updating status of missing draft", () => {
    const repo = createMemoryRepository();
    expect(repo.setDraftStatus("missing", "ready")).toBeNull();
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

  it("returns null when automation run is missing", () => {
    const repo = createMemoryRepository();
    expect(repo.getAutomationRun("missing")).toBeNull();
  });

  it("rejects invalid draft input", () => {
    const repo = createMemoryRepository();
    expect(() =>
      repo.createDraft({
        ...draftInput,
        titleOptions: ["标题1"]
      })
    ).toThrow();
  });

  it("rejects creating automation run for missing draft when FK is enabled", () => {
    const repo = createMemoryRepository();
    expect(() => repo.createAutomationRun("missing", "started", "Opening creator center")).toThrow(
      /FOREIGN KEY|constraint/i
    );
  });

  it("throws when stored JSON arrays are corrupted", () => {
    const { db, repository } = createMemoryStore();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO drafts (
        id, topic, template, selected_title, title_options_json, body, hashtags_json,
        cover_ideas_json, fact_checks_json, image_paths_json, status, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )`
    ).run(
      "bad-draft",
      "bad topic",
      "auto",
      "bad title",
      "\"single string\"",
      "正文",
      JSON.stringify(["通勤", "包包推荐"]),
      JSON.stringify(["封面建议"]),
      JSON.stringify(["确认容量描述"]),
      JSON.stringify([]),
      "draft",
      now,
      now
    );

    expect(() => repository.getDraft("bad-draft")).toThrowError("Stored JSON field must be an array");
    expect(() => repository.listDrafts()).toThrowError("Stored JSON field must be an array");
  });

  it("stores accounts, personas, matrix jobs, and matrix job items", () => {
    const repo = createMemoryRepository();
    const account = repo.createAccount({
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "review",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });

    const persona = repo.upsertAccountPersona(account.id, {
      tone: "像本地闺蜜分享",
      audience: "上海周末出门人群",
      styleRules: ["先给结论", "保留避坑"],
      bannedPhrases: ["全网最低价"],
      tagPreferences: ["上海探店", "周末去处"],
      promptTemplate: "先写体验，再写建议"
    });

    const draft = repo.createDraft(draftInput);
    const job = repo.createMatrixJob({
      topic: "五一上海两日游",
      sourceBrief: "主打吃喝玩乐",
      imagePaths: ["/tmp/a.png"],
      windowStart: "2026-04-26T10:00:00.000Z",
      windowEnd: "2026-04-26T14:00:00.000Z"
    });

    const item = repo.createMatrixJobItem({
      matrixJobId: job.id,
      accountId: account.id,
      draftId: draft.id,
      plannedPublishAt: "2026-04-26T11:00:00.000Z",
      reviewStatus: "pending",
      runStatus: "queued"
    });

    expect(repo.listAccounts()).toHaveLength(1);
    expect(repo.getAccount(account.id)?.profileKey).toBe("shop-a");
    expect(repo.getAccountPersona(account.id)?.tone).toBe("像本地闺蜜分享");
    expect(persona.tagPreferences).toEqual(["上海探店", "周末去处"]);
    expect(repo.listMatrixJobs()).toHaveLength(1);
    expect(repo.listMatrixJobItems(job.id)[0]).toMatchObject({
      id: item.id,
      accountId: account.id,
      draftId: draft.id,
      reviewStatus: "pending",
      runStatus: "queued"
    });
  });

  it("updates matrix review state, due queues, and account login checks", () => {
    const repo = createMemoryRepository();
    const account = repo.createAccount({
      name: "攻略号 B",
      profileKey: "guide-b",
      publishMode: "auto",
      defaultWindowStart: "09:00",
      defaultWindowEnd: "11:00",
      notes: "工作日早上发"
    });
    const draft = repo.createDraft(draftInput);
    const job = repo.createMatrixJob({
      topic: "上海早午餐推荐",
      sourceBrief: "",
      imagePaths: [],
      windowStart: "2026-04-26T08:00:00.000Z",
      windowEnd: "2026-04-26T12:00:00.000Z"
    });
    const item = repo.createMatrixJobItem({
      matrixJobId: job.id,
      accountId: account.id,
      draftId: draft.id,
      plannedPublishAt: "2026-04-26T09:30:00.000Z",
      reviewStatus: "not_required",
      runStatus: "queued"
    });
    const run = repo.createAutomationRun(draft.id, "started", "开始自动发布");

    repo.recordAccountProfileCheck(account.id, "ok", "已登录");
    repo.markMatrixItemRunState(item.id, {
      reviewStatus: "approved",
      runStatus: "running",
      attemptCount: 1,
      lastAttemptAt: "2026-04-26T09:31:00.000Z",
      errorMessage: null,
      lastRunId: run.id
    });

    const dueItems = repo.listDueMatrixItems("2026-04-26T10:00:00.000Z");

    expect(repo.listReviewQueue()).toEqual([]);
    expect(repo.listAccountProfileChecks(account.id)[0]).toMatchObject({
      accountId: account.id,
      status: "ok",
      message: "已登录"
    });
    expect(dueItems[0]).toMatchObject({
      id: item.id,
      runStatus: "running",
      attemptCount: 1,
      lastRunId: run.id
    });
  });
});
