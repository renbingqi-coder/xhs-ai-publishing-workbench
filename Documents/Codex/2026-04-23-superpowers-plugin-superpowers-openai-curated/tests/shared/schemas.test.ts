import {
  draftStatusSchema,
  generatedNoteSchema,
  templateSchema,
  upsertDraftSchema
} from "../../src/shared/schemas";

describe("shared schemas", () => {
  it("accepts a complete AI generated note", () => {
    const parsed = generatedNoteSchema.parse({
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面放通勤场景", "封面展示容量"],
      factChecks: ["确认价格和库存"],
      template: "shopping"
    });

    expect(parsed.titleOptions).toHaveLength(5);
    expect(parsed.template).toBe("shopping");
  });

  it("rejects fewer than five title options", () => {
    expect(() =>
      generatedNoteSchema.parse({
        titleOptions: ["标题1"],
        body: "正文内容",
        hashtags: ["通勤"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认事实"],
        template: "auto"
      })
    ).toThrow();
  });

  it("normalizes hashtags and validates draft input", () => {
    const parsed = upsertDraftSchema.parse({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "通勤包这样选",
      titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
      body: "正文",
      hashtags: ["#通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认容量描述"],
      imagePaths: []
    });

    expect(parsed.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("exposes stable enum values", () => {
    expect(templateSchema.options).toEqual(["auto", "shopping", "local", "knowledge", "personal"]);
    expect(draftStatusSchema.options).toEqual(["draft", "ready", "filled", "failed"]);
  });
});
