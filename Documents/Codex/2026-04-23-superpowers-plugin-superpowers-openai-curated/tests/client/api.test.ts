import { generateDraft, uploadImages } from "../../src/client/api";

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
      "http://127.0.0.1:4317/api/uploads/images",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData)
      })
    );
  });
});
