import {
  accountPublishModeSchema,
  accountSchema,
  accountStatusSchema,
  automationRunStatusSchema,
  createMatrixJobSchema,
  draftPublishAccountSchema,
  draftStatusSchema,
  generatedNoteSchema,
  matrixJobStatusSchema,
  matrixReviewStatusSchema,
  matrixRunStatusSchema,
  templateSchema,
  upsertDraftSchema
} from "../../src/shared/schemas";
import type { UpsertDraftInput } from "../../src/shared/schemas";

const draftInputWithoutImagePaths = {
  topic: "春天通勤包推荐",
  template: "auto",
  selectedTitle: "通勤包这样选",
  titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
  body: "正文",
  hashtags: ["#通勤", "包包推荐"],
  coverIdeas: ["封面建议"],
  factChecks: ["确认容量描述"]
} satisfies UpsertDraftInput;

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

  it("clamps generated and saved titles to the xiaohongshu 20-character limit", () => {
    const generated = generatedNoteSchema.parse({
      titleOptions: [
        "五一南京特种兵攻略！3天2夜不踩雷路线冲呀",
        "这个标题也要超过二十个字才行真的很长",
        "标题3",
        "标题4",
        "标题5"
      ],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面放通勤场景"],
      factChecks: ["确认价格和库存"],
      template: "shopping"
    });

    const saved = upsertDraftSchema.parse({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "五一南京特种兵攻略！3天2夜不踩雷路线冲呀",
      titleOptions: [
        "五一南京特种兵攻略！3天2夜不踩雷路线冲呀",
        "这个标题也要超过二十个字才行真的很长",
        "标题3",
        "标题4",
        "标题5"
      ],
      body: "正文",
      hashtags: ["#通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认容量描述"],
      imagePaths: []
    });

    expect(Array.from(generated.titleOptions[0])).toHaveLength(20);
    expect(Array.from(generated.titleOptions[1]).length).toBeLessThanOrEqual(20);
    expect(Array.from(saved.selectedTitle)).toHaveLength(20);
    expect(Array.from(saved.titleOptions[0])).toHaveLength(20);
  });

  it("defaults omitted image paths to an empty array", () => {
    const parsed = upsertDraftSchema.parse(draftInputWithoutImagePaths);

    expect(parsed.imagePaths).toEqual([]);
  });

  it("exposes stable automation run status values", () => {
    expect(automationRunStatusSchema.options).toEqual([
      "started",
      "waiting_login",
      "filled",
      "published",
      "failed",
      "cancelled"
    ]);
  });

  it("exposes stable enum values", () => {
    expect(templateSchema.options).toEqual(["auto", "shopping", "local", "knowledge", "personal"]);
    expect(draftStatusSchema.options).toEqual(["draft", "ready", "filled", "published", "failed"]);
  });

  it("exposes stable matrix publishing enum values", () => {
    expect(accountPublishModeSchema.options).toEqual(["auto", "review"]);
    expect(accountStatusSchema.options).toEqual(["active", "paused", "login_expired"]);
    expect(matrixJobStatusSchema.options).toEqual([
      "drafting",
      "scheduled",
      "running",
      "completed",
      "partial_failed",
      "failed"
    ]);
    expect(matrixReviewStatusSchema.options).toEqual(["not_required", "pending", "approved", "rejected", "expired"]);
    expect(matrixRunStatusSchema.options).toEqual(["queued", "running", "succeeded", "failed", "skipped"]);
  });

  it("parses matrix job creation input with multiple accounts", () => {
    const parsed = createMatrixJobSchema.parse({
      topic: "五一去上海",
      sourceBrief: "吃喝玩乐和避坑",
      accountIds: ["acc-1", "acc-2"],
      imagePaths: ["/tmp/a.png"],
      windowStart: "2026-04-26T10:00:00.000Z",
      windowEnd: "2026-04-26T14:00:00.000Z"
    });

    expect(parsed.accountIds).toEqual(["acc-1", "acc-2"]);
    expect(parsed.imagePaths).toEqual(["/tmp/a.png"]);
  });

  it("parses account records with matrix settings", () => {
    const parsed = accountSchema.parse({
      id: "acc-1",
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "review",
      status: "active",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: "",
      createdAt: "2026-04-26T10:00:00.000Z",
      updatedAt: "2026-04-26T10:00:00.000Z"
    });

    expect(parsed.profileKey).toBe("shop-a");
    expect(parsed.publishMode).toBe("review");
  });

  it("parses single-draft publish account requests", () => {
    const parsed = draftPublishAccountSchema.parse({
      accountId: "acc-1"
    });

    expect(parsed.accountId).toBe("acc-1");
  });
});
