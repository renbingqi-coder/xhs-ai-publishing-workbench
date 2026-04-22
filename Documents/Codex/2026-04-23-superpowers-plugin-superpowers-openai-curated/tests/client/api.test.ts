import { generateDraft } from "../../src/client/api";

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
      "http://127.0.0.1:4317/api/generate",
      expect.objectContaining({ method: "POST" })
    );
  });
});
