import { getConfig } from "../../src/server/config";

describe("getConfig", () => {
  it("throws for invalid PORT", () => {
    expect(() =>
      getConfig({
        PORT: "abc"
      } as NodeJS.ProcessEnv)
    ).toThrow("Invalid PORT: abc. Expected a positive integer.");
  });

  it("falls back to defaults", () => {
    const config = getConfig({
      PORT: undefined,
      DATABASE_PATH: undefined,
      UPLOADS_DIR: undefined,
      DEBUG_DIR: undefined,
      BROWSER_PROFILE_DIR: undefined,
      XHS_CREATOR_URL: undefined,
      OPENAI_API_KEY: undefined,
      OPENAI_BASE_URL: undefined,
      OPENAI_MODEL: undefined
    } as NodeJS.ProcessEnv);

    expect(config.port).toBe(4317);
    expect(config.databasePath.endsWith("/data/workbench.sqlite")).toBe(true);
    expect(config.uploadsDir.endsWith("/data/uploads")).toBe(true);
    expect(config.debugDir.endsWith("/data/debug")).toBe(true);
    expect(config.browserProfileDir.endsWith("/data/browser-profile")).toBe(true);
    expect(config.openaiBaseUrl).toBe("https://api.deepseek.com/v1");
    expect(config.openaiModel).toBe("deepseek-chat");
  });
});
