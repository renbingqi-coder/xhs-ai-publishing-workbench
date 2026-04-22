import { buildPrompt, generateNote } from "../../src/server/ai/generator";

describe("AI generator", () => {
  it("builds a template-aware prompt", () => {
    const prompt = buildPrompt({ topic: "春天通勤包推荐", template: "shopping" });

    expect(prompt).toContain("春天通勤包推荐");
    expect(prompt).toContain("带货/商品种草");
    expect(prompt).toContain("factChecks");
    expect(prompt).toContain("JSON");
  });

  it("parses valid model JSON", async () => {
    const note = await generateNote(
      { topic: "春天通勤包推荐", template: "auto" },
      {
        createCompletion: async () =>
          JSON.stringify({
            titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
            body: "正文内容",
            hashtags: ["通勤", "包包推荐"],
            coverIdeas: ["封面放通勤场景"],
            factChecks: ["确认价格"],
            template: "auto"
          })
      }
    );

    expect(note.titleOptions).toHaveLength(5);
    expect(note.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("throws a readable error for invalid JSON", async () => {
    await expect(
      generateNote(
        { topic: "春天通勤包推荐", template: "auto" },
        { createCompletion: async () => "not json" }
      )
    ).rejects.toThrow("AI response was not valid JSON");
  });
});
