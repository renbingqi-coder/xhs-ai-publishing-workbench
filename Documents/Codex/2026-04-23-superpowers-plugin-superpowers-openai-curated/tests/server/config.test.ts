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
      HOST: undefined,
      DATABASE_PATH: undefined,
      UPLOADS_DIR: undefined,
      DEBUG_DIR: undefined,
      FRONTEND_DIST_DIR: undefined,
      BROWSER_PROFILE_DIR: undefined,
      XHS_CREATOR_URL: undefined,
      OPENAI_API_KEY: undefined,
      OPENAI_BASE_URL: undefined,
      OPENAI_MODEL: undefined
    } as NodeJS.ProcessEnv);

    expect(config.port).toBe(4317);
    expect(config.host).toBe("127.0.0.1");
    expect(config.databasePath.endsWith("/data/workbench.sqlite")).toBe(true);
    expect(config.uploadsDir.endsWith("/data/uploads")).toBe(true);
    expect(config.debugDir.endsWith("/data/debug")).toBe(true);
    expect(config.frontendDistDir).toBeUndefined();
    expect(config.browserProfileDir.endsWith("/data/browser-profile")).toBe(true);
    expect(config.openaiBaseUrl).toBe("https://api.deepseek.com/v1");
    expect(config.openaiModel).toBe("deepseek-chat");
  });

  it("accepts a custom host and frontend dist directory", () => {
    const config = getConfig({
      HOST: "0.0.0.0",
      FRONTEND_DIST_DIR: "./dist"
    } as NodeJS.ProcessEnv);

    expect(config.host).toBe("0.0.0.0");
    expect(config.frontendDistDir?.endsWith("/dist")).toBe(true);
  });

  it("enables headless browser automation for remote deployments", () => {
    const config = getConfig({
      BROWSER_HEADLESS: "true"
    } as NodeJS.ProcessEnv);

    expect(config.browserHeadless).toBe(true);
  });
});
