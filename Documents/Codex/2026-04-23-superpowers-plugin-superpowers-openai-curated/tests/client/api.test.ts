import {
  checkAccountLogin,
  createAccount,
  createMatrixJob,
  generateDraft,
  openAccountLogin,
  preparePublish,
  publishDraft,
  resolveApiBaseUrl,
  rebindAccountLogin,
  uploadImages
} from "../../src/client/api";

describe("client API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the backend origin by default instead of relying on the Vite proxy", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
          body: "正文内容",
          hashtags: ["上海旅行"],
          coverIdeas: ["外滩夜景"],
          factChecks: ["确认营业时间"],
          template: "auto"
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await generateDraft("五一去上海旅游", "auto");

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4318/api/generate",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("falls back to the current origin in production when no API base is configured", () => {
    expect(
      resolveApiBaseUrl(
        { DEV: false, VITE_API_BASE_URL: "" },
        new URL("http://203.0.113.10:4318")
      )
    ).toBe("http://203.0.113.10:4318");
  });

  it("uploads selected images to the local upload endpoint", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          imagePaths: ["/tmp/uploads/cover-cat.png", "/tmp/uploads/detail-dog.png"]
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await uploadImages([
      new File(["cat"], "cover-cat.png", { type: "image/png" }),
      new File(["dog"], "detail-dog.png", { type: "image/png" })
    ]);

    expect(result).toEqual(["/tmp/uploads/cover-cat.png", "/tmp/uploads/detail-dog.png"]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4318/api/uploads/images",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData)
      })
    );
  });

  it("creates accounts through the matrix API", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          id: "acc_1",
          name: "探店号 A",
          profileKey: "shop-a",
          publishMode: "review",
          status: "active",
          defaultWindowStart: "18:00",
          defaultWindowEnd: "22:00",
          notes: "",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          persona: {
            id: "persona_1",
            accountId: "acc_1",
            tone: "像本地闺蜜分享",
            audience: "周末城市漫游人群",
            styleRules: ["先给结论"],
            bannedPhrases: ["全网最低价"],
            tagPreferences: ["上海探店"],
            promptTemplate: "先写体验，再写建议",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          latestCheck: null
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createAccount({
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "review",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: "",
      persona: {
        tone: "像本地闺蜜分享",
        audience: "周末城市漫游人群",
        styleRules: ["先给结论"],
        bannedPhrases: ["全网最低价"],
        tagPreferences: ["上海探店"],
        promptTemplate: "先写体验，再写建议"
      }
    });

    expect(result.name).toBe("探店号 A");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4318/api/accounts",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("creates matrix jobs through the matrix API", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          job: {
            id: "job_1",
            topic: "五一上海两日游",
            sourceBrief: "吃喝玩乐",
            imagePaths: [],
            windowStart: "2026-04-26T10:00:00.000Z",
            windowEnd: "2026-04-26T14:00:00.000Z",
            status: "scheduled",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          items: []
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createMatrixJob({
      topic: "五一上海两日游",
      sourceBrief: "吃喝玩乐",
      accountIds: ["acc_1"],
      imagePaths: [],
      windowStart: "2026-04-26T10:00:00.000Z",
      windowEnd: "2026-04-26T14:00:00.000Z"
    });

    expect(result.job.status).toBe("scheduled");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4318/api/matrix-jobs",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("opens, checks, and rebinds account login sessions through the matrix API", async () => {
    const responseBody = {
      id: "acc_1",
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "review",
      status: "active",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      persona: {
        id: "persona_1",
        accountId: "acc_1",
        tone: "像本地闺蜜分享",
        audience: "周末城市漫游人群",
        styleRules: ["先给结论"],
        bannedPhrases: ["全网最低价"],
        tagPreferences: ["上海探店"],
        promptTemplate: "先写体验，再写建议",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      latestCheck: {
        id: "check_1",
        accountId: "acc_1",
        checkedAt: new Date().toISOString(),
        status: "ok",
        message: "已登录，可直接自动发布"
      }
    };

    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(responseBody), {
        headers: { "Content-Type": "application/json" }
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const opened = await openAccountLogin("acc_1");
    const checked = await checkAccountLogin("acc_1");
    const rebound = await rebindAccountLogin("acc_1");

    expect(opened.latestCheck?.status).toBe("ok");
    expect(checked.latestCheck?.message).toBe("已登录，可直接自动发布");
    expect(rebound.latestCheck?.accountId).toBe("acc_1");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:4318/api/accounts/acc_1/open-login",
      expect.objectContaining({ method: "POST" })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:4318/api/accounts/acc_1/check-login",
      expect.objectContaining({ method: "POST" })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:4318/api/accounts/acc_1/rebind-login",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("sends the selected account when preparing or publishing a single draft", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const body =
        url.endsWith("/prepare-publish")
          ? {
              id: "run_prepare",
              draftId: "draft_1",
              status: "started",
              message: "Opening creator center",
              createdAt: new Date().toISOString()
            }
          : {
              id: "run_publish",
              draftId: "draft_1",
              status: "published",
              message: "发布成功",
              createdAt: new Date().toISOString()
            };
      return new Response(JSON.stringify(body), {
        status: 202,
        headers: { "Content-Type": "application/json" }
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await preparePublish("draft_1", "acc_1");
    await publishDraft("draft_1", "acc_1");

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:4318/api/drafts/draft_1/prepare-publish",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: "acc_1" })
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:4318/api/drafts/draft_1/publish",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: "acc_1" })
      })
    );
  });
});
