import Database from "better-sqlite3";
import { Buffer } from "node:buffer";
import { vi } from "vitest";

import { createAccountLoginManager } from "../../src/server/accounts/loginManager";
import { migrate } from "../../src/server/db/connection";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";
import { closePublisherContext, launchPublisherContext } from "../../src/server/automation/publisher";
import type { AppConfig } from "../../src/server/config";

vi.mock("../../src/server/automation/publisher", () => ({
  launchPublisherContext: vi.fn(),
  closePublisherContext: vi.fn()
}));

describe("createAccountLoginManager", () => {
  function makeManagerWithPage(page: unknown) {
    const db = new Database(":memory:");
    migrate(db);
    const repo = createDraftRepository(db);
    const account = repo.createAccount({
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "auto",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });

    vi.mocked(launchPublisherContext).mockResolvedValue({
      newPage: vi.fn(async () => page)
    } as never);

    const manager = createAccountLoginManager(repo, {
      port: 4317,
      host: "127.0.0.1",
      databasePath: ":memory:",
      uploadsDir: "/tmp/uploads",
      debugDir: "/tmp/debug",
      browserProfileDir: "/tmp/browser-profile",
      browserProfileRootDir: "/tmp/browser-profile",
      browserHeadless: true,
      matrixSchedulerIntervalMs: 30_000,
      creatorUrl: "https://creator.xiaohongshu.com/publish/publish",
      openaiApiKey: "",
      openaiBaseUrl: "https://api.deepseek.com/v1",
      openaiModel: "deepseek-chat"
    } as AppConfig);

    return { account, manager };
  }

  it("returns a login preview screenshot when the account needs login", async () => {
    const page = {
      goto: vi.fn(),
      locator: vi.fn(() => ({
        count: vi.fn(async () => 0)
      })),
      url: vi.fn(() => "https://creator.xiaohongshu.com/login"),
      waitForTimeout: vi.fn(),
      screenshot: vi.fn(async () => Buffer.from("login-preview"))
    };
    const { account, manager } = makeManagerWithPage(page);

    const result = await manager.openLogin(account.id);

    expect(result.latestCheck?.status).toBe("expired");
    expect(result.latestCheck?.message).toContain("云端浏览器");
    expect((result as { loginPreview?: { imageDataUrl: string } }).loginPreview?.imageDataUrl).toBe(
      `data:image/png;base64,${Buffer.from("login-preview").toString("base64")}`
    );
  });

  it("falls back to login detection when the creator page navigation times out", async () => {
    const page = {
      goto: vi.fn(async () => {
        throw new Error("Navigation timeout");
      }),
      locator: vi.fn(() => ({
        count: vi.fn(async () => 0)
      })),
      url: vi.fn(() => "https://creator.xiaohongshu.com/login"),
      waitForTimeout: vi.fn(),
      screenshot: vi.fn(async () => Buffer.from("login-preview-after-timeout"))
    };
    const { account, manager } = makeManagerWithPage(page);

    const result = await manager.openLogin(account.id);

    expect(page.goto).toHaveBeenCalledWith("https://creator.xiaohongshu.com/publish/publish", {
      waitUntil: "domcontentloaded",
      timeout: 20_000
    });
    expect(result.latestCheck?.status).toBe("expired");
    expect(result.latestCheck?.message).toContain("云端浏览器");
    expect((result as { loginPreview?: { imageDataUrl: string } }).loginPreview?.imageDataUrl).toBe(
      `data:image/png;base64,${Buffer.from("login-preview-after-timeout").toString("base64")}`
    );
  });

  it("reuses the same cloud login page while polling the same account", async () => {
    const page = {
      goto: vi.fn(),
      locator: vi.fn(() => ({
        count: vi.fn(async () => 0)
      })),
      url: vi.fn(() => "https://creator.xiaohongshu.com/login"),
      waitForTimeout: vi.fn(),
      screenshot: vi.fn(async () => Buffer.from("login-preview")),
      isClosed: vi.fn(() => false)
    };
    const db = new Database(":memory:");
    migrate(db);
    const repo = createDraftRepository(db);
    const account = repo.createAccount({
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "auto",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });
    const newPage = vi.fn(async () => page);

    vi.mocked(launchPublisherContext).mockResolvedValue({
      newPage
    } as never);

    const manager = createAccountLoginManager(repo, {
      port: 4317,
      host: "127.0.0.1",
      databasePath: ":memory:",
      uploadsDir: "/tmp/uploads",
      debugDir: "/tmp/debug",
      browserProfileDir: "/tmp/browser-profile",
      browserProfileRootDir: "/tmp/browser-profile",
      browserHeadless: true,
      matrixSchedulerIntervalMs: 30_000,
      creatorUrl: "https://creator.xiaohongshu.com/publish/publish",
      openaiApiKey: "",
      openaiBaseUrl: "https://api.deepseek.com/v1",
      openaiModel: "deepseek-chat"
    } as AppConfig);

    await manager.openLogin(account.id);
    await manager.checkLogin(account.id);
    await manager.checkLogin(account.id);

    expect(newPage).toHaveBeenCalledTimes(1);
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it("drops the cached cloud login page before rebinding an account", async () => {
    const pages = [Buffer.from("first-login-preview"), Buffer.from("second-login-preview")].map((screenshot) => ({
      goto: vi.fn(),
      locator: vi.fn(() => ({
        count: vi.fn(async () => 0)
      })),
      url: vi.fn(() => "https://creator.xiaohongshu.com/login"),
      waitForTimeout: vi.fn(),
      screenshot: vi.fn(async () => screenshot),
      isClosed: vi.fn(() => false)
    }));
    const db = new Database(":memory:");
    migrate(db);
    const repo = createDraftRepository(db);
    const account = repo.createAccount({
      name: "探店号 A",
      profileKey: "shop-a",
      publishMode: "auto",
      defaultWindowStart: "18:00",
      defaultWindowEnd: "22:00",
      notes: ""
    });
    const newPage = vi.fn()
      .mockResolvedValueOnce(pages[0])
      .mockResolvedValueOnce(pages[1]);

    vi.mocked(launchPublisherContext).mockResolvedValue({
      newPage
    } as never);

    const manager = createAccountLoginManager(repo, {
      port: 4317,
      host: "127.0.0.1",
      databasePath: ":memory:",
      uploadsDir: "/tmp/uploads",
      debugDir: "/tmp/debug",
      browserProfileDir: "/tmp/browser-profile",
      browserProfileRootDir: "/tmp/browser-profile",
      browserHeadless: true,
      matrixSchedulerIntervalMs: 30_000,
      creatorUrl: "https://creator.xiaohongshu.com/publish/publish",
      openaiApiKey: "",
      openaiBaseUrl: "https://api.deepseek.com/v1",
      openaiModel: "deepseek-chat"
    } as AppConfig);

    await manager.openLogin(account.id);
    const result = await manager.rebindLogin(account.id);

    expect(closePublisherContext).toHaveBeenCalledWith(expect.any(Object), "shop-a");
    expect(newPage).toHaveBeenCalledTimes(2);
    expect((result as { loginPreview?: { imageDataUrl: string } }).loginPreview?.imageDataUrl).toBe(
      `data:image/png;base64,${Buffer.from("second-login-preview").toString("base64")}`
    );
  });
});
