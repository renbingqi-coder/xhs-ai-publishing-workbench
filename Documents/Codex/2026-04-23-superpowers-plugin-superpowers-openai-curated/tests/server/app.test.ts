import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { createApp } from "../../src/server/http/app";
import { migrate } from "../../src/server/db/connection";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";
import { createMatrixService } from "../../src/server/matrix/service";

function makeApp(options?: { frontendDistDir?: string }) {
  const db = new Database(":memory:");
  migrate(db);
  const repo = createDraftRepository(db);
  const prepareCalls: Array<{ draftId: string; profileKey?: string }> = [];
  const publishCalls: Array<{ draftId: string; profileKey?: string }> = [];
  const matrixService = createMatrixService(repo, {
    createCompletion: async () =>
      JSON.stringify({
        titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["通勤", "包包推荐"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认价格"],
        template: "auto"
      })
  });

  function buildAccountDetail(accountId: string) {
    const account = repo.getAccount(accountId);
    if (!account) {
      throw new Error("Account not found");
    }
    return {
      ...account,
      persona: repo.getAccountPersona(account.id),
      latestCheck: repo.listAccountProfileChecks(account.id)[0] ?? null
    };
  }

  const app = createApp({
    frontendDistDir: options?.frontendDistDir,
    repo,
    generator: async () => ({
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      template: "auto"
    }),
    preparePublish: async (draftId: string, profileKey?: string) => {
      prepareCalls.push({ draftId, profileKey });
      return repo.createAutomationRun(draftId, "started", "Opening creator center");
    },
    publishDraft: async (draftId: string, profileKey?: string) => {
      publishCalls.push({ draftId, profileKey });
      return repo.createAutomationRun(draftId, "published", "发布成功");
    },
    createMatrixJob: async (input) => matrixService.createJob(input),
    listMatrixJobItems: (matrixJobId) => matrixService.listJobItems(matrixJobId),
    listMatrixReviewQueue: () => matrixService.listDashboard().reviewQueue,
    openAccountLogin: async (accountId) => {
      repo.recordAccountProfileCheck(accountId, "unknown", "云端浏览器已打开，请在授权预览里扫码或确认登录");
      return buildAccountDetail(accountId);
    },
    approveMatrixItem: (itemId) => matrixService.approveItem(itemId),
    rejectMatrixItem: (itemId) => matrixService.rejectItem(itemId),
    retryMatrixItem: (itemId) => matrixService.retryItem(itemId),
    listMatrixRuns: () => matrixService.listDashboard().runs,
    checkAccountLogin: async (accountId) => {
      repo.recordAccountProfileCheck(accountId, "unknown", "待确认，请检查云端授权窗口里的登录状态");
      return buildAccountDetail(accountId);
    },
    rebindAccountLogin: async (accountId) => {
      repo.recordAccountProfileCheck(accountId, "unknown", "已重新打开云端浏览器，请退出旧账号并扫码登录目标账号");
      return buildAccountDetail(accountId);
    },
    uploadImages: async (files) => files.map((file) => `/tmp/uploads/${file.originalname}`)
  });
  return { app, repo, prepareCalls, publishCalls };
}

describe("API", () => {
  it("generates a draft payload", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/generate")
      .send({ topic: "春天通勤包推荐", template: "auto" })
      .expect(200);

    expect(response.body.titleOptions).toHaveLength(5);
    expect(response.body.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("allows localhost tools on non-default dev ports through CORS", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .get("/api/accounts")
      .set("Origin", "http://127.0.0.1:5174")
      .expect(200);

    expect(response.headers["access-control-allow-origin"]).toBe("http://127.0.0.1:5174");
  });

  it("serves the built frontend when a dist directory is configured", async () => {
    const frontendDistDir = fs.mkdtempSync(path.join(os.tmpdir(), "xhs-dist-"));
    fs.writeFileSync(path.join(frontendDistDir, "index.html"), "<!doctype html><html><body>prod app</body></html>");
    const { app } = makeApp({ frontendDistDir });

    const response = await request(app).get("/").expect(200);

    expect(response.text).toContain("prod app");
  });

  it("creates and lists drafts", async () => {
    const { app } = makeApp();
    const payload = {
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "标题1",
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      imagePaths: []
    };

    const created = await request(app).post("/api/drafts").send(payload).expect(201);
    const listed = await request(app).get("/api/drafts").expect(200);

    expect(created.body.id).toBeTruthy();
    expect(listed.body).toHaveLength(1);
  });

  it("starts prepare publish for an existing draft", async () => {
    const { app, prepareCalls } = makeApp();
    const account = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);
    const created = await request(app)
      .post("/api/drafts")
      .send({
        topic: "春天通勤包推荐",
        template: "auto",
        selectedTitle: "标题1",
        titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["通勤"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认价格"],
        imagePaths: []
      })
      .expect(201);

    const run = await request(app)
      .post(`/api/drafts/${created.body.id}/prepare-publish`)
      .send({ accountId: account.body.id })
      .expect(202);

    expect(run.body.status).toBe("started");
    expect(prepareCalls).toEqual([{ draftId: created.body.id, profileKey: "shop-a" }]);
  });

  it("publishes an existing draft", async () => {
    const { app, publishCalls } = makeApp();
    const account = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);
    const created = await request(app)
      .post("/api/drafts")
      .send({
        topic: "春天通勤包推荐",
        template: "auto",
        selectedTitle: "标题1",
        titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["通勤"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认价格"],
        imagePaths: []
      })
      .expect(201);

    const run = await request(app)
      .post(`/api/drafts/${created.body.id}/publish`)
      .send({ accountId: account.body.id })
      .expect(202);

    expect(run.body.status).toBe("published");
    expect(run.body.message).toBe("发布成功");
    expect(publishCalls).toEqual([{ draftId: created.body.id, profileKey: "shop-a" }]);
  });

  it("rejects single publish when the selected account is paused", async () => {
    const { app, repo } = makeApp();
    const account = repo.createAccount({
      name: "暂停账号",
      profileKey: "paused-account",
      publishMode: "review",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });
    repo.updateAccount(account.id, { ...account, status: "paused" });
    const draft = repo.createDraft({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "标题1",
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      imagePaths: []
    });

    const response = await request(app)
      .post(`/api/drafts/${draft.id}/publish`)
      .send({ accountId: account.id })
      .expect(409);

    expect(response.body.error).toContain("暂停");
  });

  it("rejects single publish when the selected account login has expired", async () => {
    const { app, repo } = makeApp();
    const account = repo.createAccount({
      name: "过期账号",
      profileKey: "expired-account",
      publishMode: "review",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });
    repo.updateAccount(account.id, { ...account, status: "login_expired" });
    const draft = repo.createDraft({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "标题1",
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      imagePaths: []
    });

    const response = await request(app)
      .post(`/api/drafts/${draft.id}/prepare-publish`)
      .send({ accountId: account.id })
      .expect(409);

    expect(response.body.error).toContain("登录");
  });

  it("uploads local images into the local cache directory", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/uploads/images")
      .attach("images", Buffer.from("fake-image"), {
        filename: "cover.png",
        contentType: "image/png"
      })
      .expect(200);

    expect(response.body.imagePaths).toHaveLength(1);
    expect(response.body.imagePaths[0]).toContain("cover");
  });

  it("creates accounts and lists them with persona details", async () => {
    const { app } = makeApp();

    const created = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);

    const listed = await request(app).get("/api/accounts").expect(200);

    expect(created.body.name).toBe("探店号 A");
    expect(created.body.persona.tone).toBe("像本地闺蜜分享");
    expect(listed.body).toHaveLength(1);
  });

  it("opens, checks, and rebinds account login windows", async () => {
    const { app } = makeApp();

    const created = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);

    const opened = await request(app)
      .post(`/api/accounts/${created.body.id}/open-login`)
      .expect(200);

    expect(opened.body.latestCheck.status).toBe("unknown");
    expect(opened.body.latestCheck.message).toContain("云端浏览器");

    const checked = await request(app)
      .post(`/api/accounts/${created.body.id}/check-login`)
      .expect(200);

    expect(checked.body.latestCheck.status).toBe("unknown");
    expect(checked.body.latestCheck.message).toContain("云端授权窗口");

    const rebound = await request(app)
      .post(`/api/accounts/${created.body.id}/rebind-login`)
      .expect(200);

    expect(rebound.body.latestCheck.status).toBe("unknown");
    expect(rebound.body.latestCheck.message).toContain("重新打开云端浏览器");
  });

  it("creates matrix jobs and returns per-account items", async () => {
    const { app } = makeApp();

    const account = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);

    const job = await request(app)
      .post("/api/matrix-jobs")
      .send({
        topic: "五一上海两日游",
        sourceBrief: "吃喝玩乐",
        accountIds: [account.body.id],
        imagePaths: [],
        windowStart: "2026-04-26T10:00:00.000Z",
        windowEnd: "2026-04-26T14:00:00.000Z"
      })
      .expect(201);

    const items = await request(app).get(`/api/matrix-jobs/${job.body.job.id}/items`).expect(200);

    expect(job.body.items).toHaveLength(1);
    expect(items.body[0].accountName).toBe("探店号 A");
    expect(items.body[0].reviewStatus).toBe("pending");
  });

  it("approves matrix review items and exposes run history", async () => {
    const { app } = makeApp();

    const account = await request(app)
      .post("/api/accounts")
      .send({
        name: "探店号 A",
        profileKey: "shop-a",
        publishMode: "review",
        defaultWindowStart: "18:00",
        defaultWindowEnd: "22:00",
        notes: "",
        persona: {
          tone: "像本地闺蜜分享",
          audience: "上海周末出门人群",
          styleRules: ["先给结论"],
          bannedPhrases: ["全网最低价"],
          tagPreferences: ["上海探店"],
          promptTemplate: "先写体验，再写建议"
        }
      })
      .expect(201);

    const job = await request(app)
      .post("/api/matrix-jobs")
      .send({
        topic: "五一上海两日游",
        sourceBrief: "吃喝玩乐",
        accountIds: [account.body.id],
        imagePaths: [],
        windowStart: "2026-04-26T10:00:00.000Z",
        windowEnd: "2026-04-26T14:00:00.000Z"
      })
      .expect(201);

    const queue = await request(app).get("/api/matrix-review-queue").expect(200);
    const approved = await request(app)
      .post(`/api/matrix-items/${queue.body[0].id}/approve`)
      .expect(200);
    const runs = await request(app).get("/api/matrix-runs").expect(200);

    expect(approved.body.reviewStatus).toBe("approved");
    expect(runs.body[0].matrixJobId).toBe(job.body.job.id);
  });
});
