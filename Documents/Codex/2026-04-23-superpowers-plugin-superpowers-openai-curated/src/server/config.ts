import "dotenv/config.js";
import path from "node:path";

export type AppConfig = {
  port: number;
  host: string;
  databasePath: string;
  uploadsDir: string;
  debugDir: string;
  frontendDistDir?: string;
  browserProfileDir: string;
  browserProfileRootDir: string;
  browserHeadless: boolean;
  matrixSchedulerIntervalMs: number;
  creatorUrl: string;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
};

function parseBooleanEnv(name: string, value: string | undefined, defaultValue: boolean) {
  if (value === undefined) {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new Error(`Invalid ${name}: ${value}. Expected true or false.`);
}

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
    host: env.HOST?.trim() || "127.0.0.1",
    databasePath: path.resolve(env.DATABASE_PATH ?? "./data/workbench.sqlite"),
    uploadsDir: path.resolve(env.UPLOADS_DIR ?? "./data/uploads"),
    debugDir: path.resolve(env.DEBUG_DIR ?? "./data/debug"),
    frontendDistDir: env.FRONTEND_DIST_DIR?.trim() ? path.resolve(env.FRONTEND_DIST_DIR) : undefined,
    browserProfileDir: browserProfileRootDir,
    browserProfileRootDir,
    browserHeadless: parseBooleanEnv("BROWSER_HEADLESS", env.BROWSER_HEADLESS, false),
    matrixSchedulerIntervalMs: parsedSchedulerInterval,
    creatorUrl: env.XHS_CREATOR_URL ?? "https://creator.xiaohongshu.com/publish/publish",
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: env.OPENAI_BASE_URL ?? "https://api.deepseek.com/v1",
    openaiModel: env.OPENAI_MODEL ?? "deepseek-chat"
  };
}
