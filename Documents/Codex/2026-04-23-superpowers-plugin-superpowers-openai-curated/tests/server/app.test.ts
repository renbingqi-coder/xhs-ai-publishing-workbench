import Database from "better-sqlite3";
import request from "supertest";
import { createApp } from "../../src/server/http/app";
import { migrate } from "../../src/server/db/connection";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";

function makeApp() {
  const db = new Database(":memory:");
  migrate(db);
  const repo = createDraftRepository(db);
  const app = createApp({
    repo,
    generator: async () => ({
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      template: "auto"
    }),
    preparePublish: async (draftId: string) =>
      repo.createAutomationRun(draftId, "started", "Opening creator center"),
    publishDraft: async (draftId: string) =>
      repo.createAutomationRun(draftId, "published", "发布成功"),
    uploadImages: async (files) => files.map((file) => `/tmp/uploads/${file.originalname}`)
  });
  return { app, repo };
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
    const { app } = makeApp();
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
      .expect(202);

    expect(run.body.status).toBe("started");
  });

  it("publishes an existing draft", async () => {
    const { app } = makeApp();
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
      .expect(202);

    expect(run.body.status).toBe("published");
    expect(run.body.message).toBe("发布成功");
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
});
