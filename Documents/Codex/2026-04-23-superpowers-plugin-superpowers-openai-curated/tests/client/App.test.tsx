import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../../src/client/App";

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

describe("App", () => {
  const apiUrl = (path: string) => `http://127.0.0.1:4318${path}`;

  const generatedNote = {
    titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
    body: "正文内容",
    hashtags: ["通勤", "包包推荐"],
    coverIdeas: ["封面建议"],
    factChecks: ["确认价格"],
    template: "auto"
  } satisfies {
    titleOptions: string[];
    body: string;
    hashtags: string[];
    coverIdeas: string[];
    factChecks: string[];
    template: "auto";
  };

  const generatedNote2 = {
    ...generatedNote,
    body: "新的正文内容",
    titleOptions: ["二选1", "二选2", "二选3", "二选4", "二选5"],
    template: "local"
  } satisfies {
    titleOptions: string[];
    body: string;
    hashtags: string[];
    coverIdeas: string[];
    factChecks: string[];
    template: "local";
  };

  const singleAccount = {
    id: "acc_single",
    name: "骑不快的Q",
    profileKey: "rider-q",
    publishMode: "auto",
    status: "active",
    defaultWindowStart: "18:00",
    defaultWindowEnd: "22:00",
    notes: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    persona: {
      id: "persona_single",
      accountId: "acc_single",
      tone: "像朋友聊天",
      audience: "周末出游人群",
      styleRules: ["先给结论"],
      bannedPhrases: ["闭眼冲"],
      tagPreferences: ["上海旅游"],
      promptTemplate: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    latestCheck: null
  } as const;

  function createJsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" }
    });
  }

  function createDeferredResponse(): Deferred<Response> {
    let resolve!: (value: Response) => void;
    const promise = new Promise<Response>((resolveFn) => {
      resolve = resolveFn;
    });
    return { promise, resolve };
  }

  function throwForUnexpectedRequest(url: string, init?: RequestInit): never {
    throw new Error(`Unexpected request: ${url} (${init?.method ?? "GET"})`);
  }

  async function selectSinglePublishAccount() {
    const accountSelect = (await screen.findByLabelText("发布账号")) as HTMLSelectElement;
    fireEvent.change(accountSelect, { target: { value: singleAccount.id } });
    expect(accountSelect.value).toBe(singleAccount.id);
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("generates and saves a draft with edited content", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_1",
            topic: "春天通勤包推荐",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: "正文内容",
            hashtags: ["通勤", "包包推荐"],
            coverIdeas: ["封面建议"],
            factChecks: ["确认价格"],
            imagePaths: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        if (url === apiUrl("/api/drafts/draft_1/prepare-publish") && init?.method === "POST") {
          return new Response(
            JSON.stringify({
              id: "run_1",
              draftId: "draft_1",
              status: "started",
              message: "Opening creator center",
              createdAt: new Date().toISOString()
            }),
            { status: 202, headers: { "Content-Type": "application/json" } }
          );
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("正文内容")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存草稿" })).toBeDisabled();
    const prepareButton = screen.getByRole("button", { name: "打开创作中心并填充" });
    expect(prepareButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "准备并发布" })).toBeDisabled();
    await selectSinglePublishAccount();
    expect(screen.getByRole("button", { name: "保存草稿" })).toBeEnabled();
    expect(prepareButton).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "标题2" }));
    fireEvent.change(screen.getByLabelText("正文"), {
      target: { value: "正文内容-修改版" }
    });
    fireEvent.change(screen.getByLabelText("标签"), {
      target: { value: "通勤 包包推荐 编辑" }
    });
    fireEvent.change(screen.getByLabelText("图片路径，一行一个"), {
      target: { value: "/tmp/a.png\n/tmp/b.png" }
    });

    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));

    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });
    expect(prepareButton).toBeEnabled();
    fireEvent.click(prepareButton);
    await waitFor(() => {
      expect(screen.getByText("已启动填充流程：Opening creator center")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("正文"), {
      target: { value: "正文内容-再改版" }
    });
    expect(prepareButton).toBeEnabled();
    expect(screen.queryByText("已启动填充流程：Opening creator center")).not.toBeInTheDocument();

    const draftRequest = calls.find(([requestUrl]) => requestUrl === apiUrl("/api/drafts"));
    const prepareRequest = calls.find(
      ([requestUrl]) => requestUrl === apiUrl("/api/drafts/draft_1/prepare-publish")
    );
    expect(draftRequest).toBeDefined();
    const payload = JSON.parse((draftRequest?.[1]?.body as string | undefined) ?? "{}");
    expect(payload).toMatchObject({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "标题2",
      body: "正文内容-修改版",
      hashtags: ["通勤", "包包推荐", "编辑"],
      imagePaths: ["/tmp/a.png", "/tmp/b.png"]
    });
    expect(JSON.parse((prepareRequest?.[1]?.body as string | undefined) ?? "{}")).toEqual({
      accountId: singleAccount.id
    });
  });

  it("auto-saves the current draft before opening creator center", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_auto",
            topic: "五一去上海旅游",
            template: "auto",
            selectedTitle: "标题3",
            titleOptions: generatedNote.titleOptions,
            body: "正文内容-自动保存版",
            hashtags: ["上海", "五一", "攻略"],
            coverIdeas: generatedNote.coverIdeas,
            factChecks: generatedNote.factChecks,
            imagePaths: ["/tmp/shanghai.png"],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        if (
          url === apiUrl("/api/drafts/draft_auto/prepare-publish") &&
          init?.method === "POST"
        ) {
          return createJsonResponse(
            {
              id: "run_auto",
              draftId: "draft_auto",
              status: "started",
              message: "Opening creator center",
              createdAt: new Date().toISOString()
            },
            202
          );
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "五一去上海旅游" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "标题3" }));
    fireEvent.change(screen.getByLabelText("正文"), {
      target: { value: "正文内容-自动保存版" }
    });
    fireEvent.change(screen.getByLabelText("标签"), {
      target: { value: "上海 五一 攻略" }
    });
    fireEvent.change(screen.getByLabelText("图片路径，一行一个"), {
      target: { value: "/tmp/shanghai.png" }
    });

    const prepareButton = screen.getByRole("button", { name: "打开创作中心并填充" });
    expect(prepareButton).toBeDisabled();
    await selectSinglePublishAccount();
    expect(prepareButton).toBeEnabled();

    fireEvent.click(prepareButton);

    await waitFor(() => {
      expect(screen.getByText("已启动填充流程：Opening creator center")).toBeInTheDocument();
    });

    const requestUrls = calls.map(([requestUrl]) => requestUrl);
    expect(requestUrls).toContain(apiUrl("/api/drafts"));
    expect(requestUrls).toContain(apiUrl("/api/drafts/draft_auto/prepare-publish"));
    const prepareRequest = calls.find(
      ([requestUrl]) => requestUrl === apiUrl("/api/drafts/draft_auto/prepare-publish")
    );
    expect(JSON.parse((prepareRequest?.[1]?.body as string | undefined) ?? "{}")).toEqual({
      accountId: singleAccount.id
    });
  });

  it("auto-saves the current draft before publishing automatically", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_publish_auto",
            topic: "五一去上海旅游",
            template: "auto",
            selectedTitle: "标题4",
            titleOptions: generatedNote.titleOptions,
            body: "正文内容-自动发布版",
            hashtags: ["上海", "五一", "攻略"],
            coverIdeas: generatedNote.coverIdeas,
            factChecks: generatedNote.factChecks,
            imagePaths: ["/tmp/shanghai.png"],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        if (
          url === apiUrl("/api/drafts/draft_publish_auto/publish") &&
          init?.method === "POST"
        ) {
          return createJsonResponse(
            {
              id: "run_publish_auto",
              draftId: "draft_publish_auto",
              status: "published",
              message: "发布成功",
              createdAt: new Date().toISOString()
            },
            202
          );
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "五一去上海旅游" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "标题4" }));
    fireEvent.change(screen.getByLabelText("正文"), {
      target: { value: "正文内容-自动发布版" }
    });
    fireEvent.change(screen.getByLabelText("标签"), {
      target: { value: "上海 五一 攻略" }
    });
    fireEvent.change(screen.getByLabelText("图片路径，一行一个"), {
      target: { value: "/tmp/shanghai.png" }
    });

    const publishButton = screen.getByRole("button", { name: "准备并发布" });
    expect(publishButton).toBeDisabled();
    await selectSinglePublishAccount();
    expect(publishButton).toBeEnabled();

    fireEvent.click(publishButton);

    await waitFor(() => {
      expect(screen.getByText("自动发布完成：发布成功")).toBeInTheDocument();
    });

    const requestUrls = calls.map(([requestUrl]) => requestUrl);
    expect(requestUrls).toContain(apiUrl("/api/drafts"));
    expect(requestUrls).toContain(apiUrl("/api/drafts/draft_publish_auto/publish"));
    const publishRequest = calls.find(
      ([requestUrl]) => requestUrl === apiUrl("/api/drafts/draft_publish_auto/publish")
    );
    expect(JSON.parse((publishRequest?.[1]?.body as string | undefined) ?? "{}")).toEqual({
      accountId: singleAccount.id
    });
  });

  it("uploads selected local images and merges returned cache paths into the draft", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/uploads/images") && init?.method === "POST") {
          return createJsonResponse({
            imagePaths: [
              "/tmp/uploads/cover-cat.png",
              "/tmp/uploads/detail-dog.png"
            ]
          });
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_upload",
            topic: "五一去上海旅游",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: generatedNote.body,
            hashtags: generatedNote.hashtags,
            coverIdeas: generatedNote.coverIdeas,
            factChecks: generatedNote.factChecks,
            imagePaths: ["/tmp/uploads/cover-cat.png", "/tmp/uploads/detail-dog.png"],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "五一去上海旅游" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));
    expect(await screen.findByText("标题1")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "选择图片" })).toBeInTheDocument();
    const imageInput = document.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(imageInput).not.toBeNull();

    fireEvent.change(imageInput as HTMLInputElement, {
      target: {
        files: [
          new File(["cat"], "cover-cat.png", { type: "image/png" }),
          new File(["dog"], "detail-dog.png", { type: "image/png" })
        ]
      }
    });

    await waitFor(() => {
      expect(screen.getByLabelText("图片路径，一行一个")).toHaveValue(
        "/tmp/uploads/cover-cat.png\n/tmp/uploads/detail-dog.png"
      );
    });
    expect(screen.getByText("cover-cat.png")).toBeInTheDocument();
    expect(screen.getByText("detail-dog.png")).toBeInTheDocument();

    await selectSinglePublishAccount();
    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));
    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });

    const draftRequest = calls.find(([requestUrl]) => requestUrl === apiUrl("/api/drafts"));
    const payload = JSON.parse((draftRequest?.[1]?.body as string | undefined) ?? "{}");
    expect(payload.imagePaths).toEqual([
      "/tmp/uploads/cover-cat.png",
      "/tmp/uploads/detail-dog.png"
    ]);
  });

  it("prevents duplicate prepare publish requests while one is in-flight", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const deferredPrepare = createDeferredResponse();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push([url, init]);
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_1",
            topic: "春天通勤包推荐",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: "正文内容",
            hashtags: ["通勤", "包包推荐"],
            coverIdeas: ["封面建议"],
            factChecks: ["确认价格"],
            imagePaths: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        if (url === apiUrl("/api/drafts/draft_1/prepare-publish") && init?.method === "POST") {
          return deferredPrepare.promise;
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));
    expect(await screen.findByText("标题1")).toBeInTheDocument();

    await selectSinglePublishAccount();
    fireEvent.click(screen.getByRole("button", { name: "标题2" }));
    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));

    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });

    const prepareButton = screen.getByRole("button", { name: "打开创作中心并填充" });
    fireEvent.click(prepareButton);
    fireEvent.click(prepareButton);

    const prepareCalls = calls.filter(
      ([requestUrl]) => requestUrl === apiUrl("/api/drafts/draft_1/prepare-publish")
    );
    expect(prepareCalls).toHaveLength(1);
    expect(prepareButton).toBeDisabled();

    deferredPrepare.resolve(
      new Response(
        JSON.stringify({
          id: "run_1",
          draftId: "draft_1",
          status: "started",
          message: "Opening creator center",
          createdAt: new Date().toISOString()
        }),
        { status: 202, headers: { "Content-Type": "application/json" } }
      )
    );

    await waitFor(() => {
      expect(screen.getByText("已启动填充流程：Opening creator center")).toBeInTheDocument();
    });
    expect(prepareButton).toBeEnabled();
  });

  it("ignores stale prepare responses after edit while pending", async () => {
    const deferredPrepare = createDeferredResponse();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_1",
            topic: "春天通勤包推荐",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: "正文内容",
            hashtags: ["通勤", "包包推荐"],
            coverIdeas: ["封面建议"],
            factChecks: ["确认价格"],
            imagePaths: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        if (url === apiUrl("/api/drafts/draft_1/prepare-publish") && init?.method === "POST") {
          return deferredPrepare.promise;
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));
    expect(await screen.findByText("标题1")).toBeInTheDocument();

    await selectSinglePublishAccount();
    fireEvent.click(screen.getByRole("button", { name: "标题2" }));
    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));
    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });

    const prepareButton = screen.getByRole("button", { name: "打开创作中心并填充" });
    fireEvent.click(prepareButton);
    fireEvent.change(screen.getByLabelText("正文"), {
      target: { value: "正文内容-再次修改" }
    });

    expect(prepareButton).toBeDisabled();

    deferredPrepare.resolve(
      new Response(
        JSON.stringify({
          id: "run_1",
          draftId: "draft_1",
          status: "started",
          message: "Opening creator center",
          createdAt: new Date().toISOString()
        }),
        { status: 202, headers: { "Content-Type": "application/json" } }
      )
    );

    await waitFor(() => {
      expect(screen.queryByText("已启动填充流程：Opening creator center")).not.toBeInTheDocument();
    });
    expect(prepareButton).toBeEnabled();

    fireEvent.click(prepareButton);
    await waitFor(() => {
      expect(screen.queryByText("草稿已保存")).not.toBeInTheDocument();
    });
    expect(prepareButton).toBeEnabled();
  });

  it("ignores stale generation responses after topic changes while pending", async () => {
    const deferredGenerate = createDeferredResponse();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return deferredGenerate.promise;
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));
    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "夏季通勤包推荐" }
    });

    deferredGenerate.resolve(createJsonResponse(generatedNote, 200));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "生成草稿" })).toBeEnabled();
    });
    expect(screen.queryByText("标题1")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("正文内容")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "保存草稿" })).not.toBeInTheDocument();
  });

  it("clears old draft state when generation fails on retry", async () => {
    let generateCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          generateCalls += 1;
          if (generateCalls === 1) {
            return createJsonResponse(generatedNote, 200);
          }
          return new Response("generation service unavailable", { status: 503 });
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_1",
            topic: "春天通勤包推荐",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: generatedNote.body,
            hashtags: generatedNote.hashtags,
            coverIdeas: generatedNote.coverIdeas,
            factChecks: generatedNote.factChecks,
            imagePaths: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("正文内容")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "夏季通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    await waitFor(() => {
      expect(screen.getByText("generation service unavailable")).toBeInTheDocument();
    });

    expect(screen.queryByText("标题1")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("正文内容")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "保存草稿" })).not.toBeInTheDocument();
  });

  it("resets image paths after a later successful generation", async () => {
    let generateCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          generateCalls += 1;
          if (generateCalls === 1) {
            return createJsonResponse(generatedNote, 200);
          }
          return createJsonResponse(generatedNote2, 200);
        }
        if (url === apiUrl("/api/drafts") && init?.method === "POST") {
          return createJsonResponse({
            id: "draft_1",
            topic: "春天通勤包推荐",
            template: "auto",
            selectedTitle: "标题1",
            titleOptions: generatedNote.titleOptions,
            body: generatedNote.body,
            hashtags: generatedNote.hashtags,
            coverIdeas: generatedNote.coverIdeas,
            factChecks: generatedNote.factChecks,
            imagePaths: [],
            status: "draft",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    await selectSinglePublishAccount();
    fireEvent.change(screen.getByLabelText("图片路径，一行一个"), {
      target: { value: "/tmp/a.png\n/tmp/b.png" }
    });

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "新的主题" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    await waitFor(() => {
      expect(screen.getByText("二选1")).toBeInTheDocument();
    });

    const imagePathsInput = screen.getByLabelText("图片路径，一行一个") as HTMLTextAreaElement;
    expect(imagePathsInput.value).toBe("");
    expect(screen.getByLabelText("标题")).toHaveValue("二选1");
    expect(screen.getByDisplayValue("新的正文内容")).toBeInTheDocument();
  });

  it("requires selecting an account before single-draft publish actions become available", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([singleAccount], 200);
        }
        if (url === apiUrl("/api/generate")) {
          return createJsonResponse(generatedNote, 200);
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "五一去上海旅游" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存草稿" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "打开创作中心并填充" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "准备并发布" })).toBeDisabled();

    await selectSinglePublishAccount();

    expect(screen.getByRole("button", { name: "保存草稿" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "打开创作中心并填充" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "准备并发布" })).toBeEnabled();
  });

  it("creates matrix accounts and jobs from the matrix workspace", async () => {
    const accountResponse = {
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
        audience: "上海周末出门人群",
        styleRules: ["先给结论"],
        bannedPhrases: ["全网最低价"],
        tagPreferences: ["上海探店"],
        promptTemplate: "先写体验，再写建议",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      latestCheck: null
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/accounts") && init?.method === "POST") {
          return createJsonResponse(accountResponse, 201);
        }
        if (url === apiUrl("/api/matrix-jobs") && init?.method === "POST") {
          return createJsonResponse(
            {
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
              items: [
                {
                  id: "item_1",
                  matrixJobId: "job_1",
                  accountId: "acc_1",
                  draftId: "draft_1",
                  plannedPublishAt: "2026-04-26T10:00:00.000Z",
                  reviewStatus: "pending",
                  runStatus: "queued",
                  attemptCount: 0,
                  lastAttemptAt: null,
                  errorMessage: null,
                  lastRunId: null,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  accountName: "探店号 A",
                  profileKey: "shop-a",
                  publishMode: "review",
                  selectedTitle: "标题1",
                  topic: "五一上海两日游"
                }
              ]
            },
            201
          );
        }
        if (url === apiUrl("/api/matrix-review-queue")) {
          return createJsonResponse(
            [
              {
                id: "item_1",
                matrixJobId: "job_1",
                accountId: "acc_1",
                draftId: "draft_1",
                plannedPublishAt: "2026-04-26T10:00:00.000Z",
                reviewStatus: "pending",
                runStatus: "queued",
                attemptCount: 0,
                lastAttemptAt: null,
                errorMessage: null,
                lastRunId: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                accountName: "探店号 A",
                profileKey: "shop-a",
                publishMode: "review",
                selectedTitle: "标题1",
                topic: "五一上海两日游"
              }
            ],
            200
          );
        }
        if (url === apiUrl("/api/matrix-runs")) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/matrix-jobs")) {
          return createJsonResponse([], 200);
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.click(screen.getByRole("tab", { name: "账号池" }));
    fireEvent.change(screen.getByLabelText("账号名称"), {
      target: { value: "探店号 A" }
    });
    fireEvent.change(screen.getByLabelText("Profile Key"), {
      target: { value: "shop-a" }
    });
    fireEvent.change(screen.getByLabelText("账号语气"), {
      target: { value: "像本地闺蜜分享" }
    });
    fireEvent.change(screen.getByLabelText("账号受众"), {
      target: { value: "上海周末出门人群" }
    });
    fireEvent.click(screen.getByRole("button", { name: "保存账号" }));

    expect(await screen.findByText("探店号 A")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "矩阵发布" }));
    fireEvent.change(screen.getByLabelText("主题 / Brief"), {
      target: { value: "五一上海两日游" }
    });
    fireEvent.click(screen.getByLabelText("探店号 A"));
    fireEvent.change(screen.getByLabelText("时间窗口开始"), {
      target: { value: "2026-04-26T10:00" }
    });
    fireEvent.change(screen.getByLabelText("时间窗口结束"), {
      target: { value: "2026-04-26T14:00" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成矩阵任务" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "待审核" }));
    expect(await screen.findByText("五一上海两日游")).toBeInTheDocument();
  });

  it("opens a cloud auth dialog and auto-checks login status from the account pool", async () => {
    const baseAccount = {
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
        audience: "上海周末出门人群",
        styleRules: ["先给结论"],
        bannedPhrases: ["全网最低价"],
        tagPreferences: ["上海探店"],
        promptTemplate: "先写体验，再写建议",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      latestCheck: null
    };
    let checkLoginCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([baseAccount], 200);
        }
        if (url === apiUrl("/api/accounts/acc_1/open-login") && init?.method === "POST") {
          return createJsonResponse(
            {
              ...baseAccount,
              latestCheck: {
                id: "check_open",
                accountId: "acc_1",
                checkedAt: new Date().toISOString(),
                status: "unknown",
                message: "云端浏览器已打开，请在预览里扫码登录"
              },
              loginPreview: {
                imageDataUrl: "data:image/png;base64,bG9naW4=",
                capturedAt: new Date().toISOString(),
                pageUrl: "https://creator.xiaohongshu.com/login"
              }
            },
            200
          );
        }
        if (url === apiUrl("/api/accounts/acc_1/check-login") && init?.method === "POST") {
          checkLoginCalls += 1;
          return createJsonResponse(
            {
              ...baseAccount,
              latestCheck: {
                id: "check_ok",
                accountId: "acc_1",
                checkedAt: new Date().toISOString(),
                status: "ok",
                message: "已登录，可直接自动发布"
              }
            },
            200
          );
        }
        if (url === apiUrl("/api/accounts/acc_1/rebind-login") && init?.method === "POST") {
          return createJsonResponse(
            {
              ...baseAccount,
              latestCheck: {
                id: "check_rebind",
                accountId: "acc_1",
                checkedAt: new Date().toISOString(),
                status: "unknown",
                message: "已重新打开登录窗口，请在该窗口退出旧账号并登录目标账号"
              }
            },
            200
          );
        }
        if (url === apiUrl("/api/matrix-jobs")) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/matrix-review-queue")) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/matrix-runs")) {
          return createJsonResponse([], 200);
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.click(screen.getByRole("tab", { name: "账号池" }));
    expect(await screen.findByText("探店号 A")).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "云端扫码授权" }));
    await act(async () => {
      await Promise.resolve();
    });

    const dialog = screen.getByRole("dialog", { name: "探店号 A 云端授权" });
    expect(within(dialog).getByText("云端浏览器已打开，请在预览里扫码登录")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "探店号 A 云端登录预览" })).toHaveAttribute(
      "src",
      "data:image/png;base64,bG9naW4="
    );
    expect(within(dialog).getByText(/服务端独立浏览器 Profile/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(checkLoginCalls).toBe(1);
    expect(within(dialog).getByText("已登录，可直接自动发布")).toBeInTheDocument();
  });

  it("can reopen cloud auth for rebinding an account", async () => {
    const baseAccount = {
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
        audience: "上海周末出门人群",
        styleRules: ["先给结论"],
        bannedPhrases: ["全网最低价"],
        tagPreferences: ["上海探店"],
        promptTemplate: "先写体验，再写建议",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      latestCheck: null
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === apiUrl("/api/accounts") && !init) {
          return createJsonResponse([baseAccount], 200);
        }
        if (url === apiUrl("/api/accounts/acc_1/rebind-login") && init?.method === "POST") {
          return createJsonResponse(
            {
              ...baseAccount,
              latestCheck: {
                id: "check_rebind",
                accountId: "acc_1",
                checkedAt: new Date().toISOString(),
                status: "unknown",
                message: "已重新打开云端浏览器，请退出旧账号并扫码登录目标账号"
              },
              loginPreview: {
                imageDataUrl: "data:image/png;base64,cmViaW5k",
                capturedAt: new Date().toISOString(),
                pageUrl: "https://creator.xiaohongshu.com/login"
              }
            },
            200
          );
        }
        if (url === apiUrl("/api/accounts/acc_1/check-login") && init?.method === "POST") {
          return createJsonResponse(
            {
              ...baseAccount,
              latestCheck: {
                id: "check_unknown",
                accountId: "acc_1",
                checkedAt: new Date().toISOString(),
                status: "unknown",
                message: "还没有检测到登录成功"
              }
            },
            200
          );
        }
        if (url === apiUrl("/api/matrix-jobs")) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/matrix-review-queue")) {
          return createJsonResponse([], 200);
        }
        if (url === apiUrl("/api/matrix-runs")) {
          return createJsonResponse([], 200);
        }
        return throwForUnexpectedRequest(url, init);
      })
    );

    render(<App />);

    fireEvent.click(screen.getByRole("tab", { name: "账号池" }));
    expect(await screen.findByText("探店号 A")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "重新绑定云端授权" }));
    const dialog = await screen.findByRole("dialog", { name: "探店号 A 云端授权" });
    expect(within(dialog).getByText("已重新打开云端浏览器，请退出旧账号并扫码登录目标账号")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "探店号 A 云端登录预览" })).toHaveAttribute(
      "src",
      "data:image/png;base64,cmViaW5k"
    );
  });
});
