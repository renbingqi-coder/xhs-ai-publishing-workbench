import "dotenv/config";
import path from "node:path";

export type AppConfig = {
  port: number;
  databasePath: string;
  uploadsDir: string;
  debugDir: string;
  browserProfileDir: string;
  browserProfileRootDir: string;
  matrixSchedulerIntervalMs: number;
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

  const parsedSchedulerInterval = Number(env.MATRIX_SCHEDULER_INTERVAL_MS ?? 30_000);
  if (!Number.isFinite(parsedSchedulerInterval) || parsedSchedulerInterval <= 0) {
    throw new Error(
      `Invalid MATRIX_SCHEDULER_INTERVAL_MS: ${env.MATRIX_SCHEDULER_INTERVAL_MS ?? ""}. Expected a positive number.`
    );
  }

  const browserProfileRootDir = path.resolve(env.BROWSER_PROFILE_ROOT_DIR ?? env.BROWSER_PROFILE_DIR ?? "./data/browser-profile");

  return {
    port: parsedPort,
    databasePath: path.resolve(env.DATABASE_PATH ?? "./data/workbench.sqlite"),
    uploadsDir: path.resolve(env.UPLOADS_DIR ?? "./data/uploads"),
    debugDir: path.resolve(env.DEBUG_DIR ?? "./data/debug"),
    browserProfileDir: browserProfileRootDir,
    browserProfileRootDir,
    matrixSchedulerIntervalMs: parsedSchedulerInterval,
    creatorUrl: env.XHS_CREATOR_URL ?? "https://creator.xiaohongshu.com/publish/publish",
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: env.OPENAI_BASE_URL ?? "https://api.deepseek.com/v1",
    openaiModel: env.OPENAI_MODEL ?? "deepseek-chat"
  };
}
