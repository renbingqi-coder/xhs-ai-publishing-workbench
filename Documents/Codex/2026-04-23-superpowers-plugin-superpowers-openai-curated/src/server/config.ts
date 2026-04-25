import "dotenv/config";
import path from "node:path";

export type AppConfig = {
  port: number;
  databasePath: string;
  uploadsDir: string;
  debugDir: string;
  browserProfileDir: string;
  creatorUrl: string;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
};

export function getConfig(env = process.env): AppConfig {
  const parsedPort = Number(env.PORT ?? 4317);
  if (!Number.isFinite(parsedPort) || !Number.isInteger(parsedPort) || parsedPort <= 0) {
    throw new Error(`Invalid PORT: ${env.PORT ?? ""}. Expected a positive integer.`);
  }

  return {
    port: parsedPort,
    databasePath: path.resolve(env.DATABASE_PATH ?? "./data/workbench.sqlite"),
    uploadsDir: path.resolve(env.UPLOADS_DIR ?? "./data/uploads"),
    debugDir: path.resolve(env.DEBUG_DIR ?? "./data/debug"),
    browserProfileDir: path.resolve(env.BROWSER_PROFILE_DIR ?? "./data/browser-profile"),
    creatorUrl: env.XHS_CREATOR_URL ?? "https://creator.xiaohongshu.com/publish/publish",
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: env.OPENAI_BASE_URL ?? "https://api.deepseek.com/v1",
    openaiModel: env.OPENAI_MODEL ?? "deepseek-chat"
  };
}
