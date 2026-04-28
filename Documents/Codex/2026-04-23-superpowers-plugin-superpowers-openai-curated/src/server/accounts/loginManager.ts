import type { AccountDetail, AccountProfileCheckStatus, LoginPreview } from "../../shared/schemas";
import type { Page } from "playwright";
import { launchPublisherContext, closePublisherContext } from "../automation/publisher";
import { creatorSelectors } from "../automation/selectors";
import type { AppConfig } from "../config";
import type { createDraftRepository } from "../drafts/draftRepository";

type DraftRepository = ReturnType<typeof createDraftRepository>;
type LoginPageSession = {
  page: Page;
  navigated: boolean;
};

const creatorReadySelectors = [
  ...creatorSelectors.imageMode,
  ...creatorSelectors.longFormMode,
  ...creatorSelectors.title,
  ...creatorSelectors.body,
  ...creatorSelectors.fileInput
];

const creatorLoginSelectors = [
  "text=登录",
  "text=扫码登录",
  "text=手机登录",
  "text=验证码登录",
  "text=请登录"
];

const qrLoginReadySelectors = [
  "[class*='qrcode'] canvas",
  "[class*='qrcode'] img",
  "[class*='qr-code'] canvas",
  "[class*='qr-code'] img",
  "canvas"
];

const qrLoginSwitchSelectors = [
  "text=扫码登录",
  "button:has-text('扫码')",
  "[aria-label*='扫码']",
  "[title*='扫码']",
  "[class*='qrcode']",
  "[class*='qr-code']",
  "[class*='qrCode']",
  "[class*='qr-login']",
  "[class*='login-qr']"
];

const phoneLoginInputSelectors = [
  "input[type='tel']",
  "input[placeholder*='手机号']",
  "input[placeholder*='手机']",
  "input[placeholder*='验证码']"
];

type LoginAction = "open" | "check" | "rebind";

async function hasVisible(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let index = 0; index < count; index += 1) {
      if (await locator.nth(index).isVisible().catch(() => false)) {
        return true;
      }
    }
  }

  return false;
}

async function clickFirstVisible(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let index = 0; index < count; index += 1) {
      const candidate = locator.nth(index);
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click({ force: true });
        return true;
      }
    }
  }

  return false;
}

async function clickLoginCardQrCorner(page: Page) {
  const viewport = (page as Page & { viewportSize?: Page["viewportSize"] }).viewportSize?.() ?? null;

  for (const selector of phoneLoginInputSelectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let index = 0; index < count; index += 1) {
      const candidate = locator.nth(index);
      if (!(await candidate.isVisible().catch(() => false))) {
        continue;
      }

      const box = await candidate.boundingBox().catch(() => null);
      if (!box) {
        continue;
      }

      const x = Math.min(box.x + box.width - 8, (viewport?.width ?? box.x + box.width - 8) - 20);
      const y = Math.max(box.y - 60, 20);
      await page.mouse.click(x, y);
      return true;
    }
  }

  return false;
}

async function preferQrLoginMode(page: Page) {
  if (await hasVisible(page, qrLoginReadySelectors)) {
    return;
  }

  if (!page.url().includes("login") && !(await hasVisible(page, creatorLoginSelectors))) {
    return;
  }

  let switched = await clickFirstVisible(page, qrLoginSwitchSelectors);
  if (switched) {
    await page.waitForTimeout(500);
  }

  if (!(await hasVisible(page, qrLoginReadySelectors))) {
    switched = await clickLoginCardQrCorner(page) || switched;
  }

  if (switched) {
    await page.waitForTimeout(800);
  }
}

async function detectLoginState(page: Page) {
  const timeoutMs = 15_000;
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await hasVisible(page, creatorReadySelectors)) {
      return "ok" as const;
    }

    if (await hasVisible(page, creatorLoginSelectors)) {
      return "expired" as const;
    }

    if (page.url().includes("login")) {
      return "expired" as const;
    }

    await page.waitForTimeout(500);
  }

  return "unknown" as const;
}

function messageForAction(action: LoginAction, status: AccountProfileCheckStatus) {
  if (status === "ok") {
    return action === "check" ? "已登录，可直接自动发布" : "云端浏览器已打开，检测到已登录";
  }

  if (status === "expired") {
    if (action === "rebind") {
      return "已重新打开云端浏览器，请退出旧账号并扫码登录目标账号";
    }
    if (action === "check") {
      return "登录已过期，请在云端授权窗口完成登录";
    }
    return "云端浏览器已打开，请在授权预览里扫码或确认登录";
  }

  if (action === "rebind") {
    return "已重新打开云端浏览器，请退出旧账号并扫码登录目标账号";
  }

  if (action === "check") {
    return "待确认，请检查云端授权窗口里的登录状态";
  }

  return "云端浏览器已打开，请在授权预览里扫码或确认登录";
}

async function captureLoginPreview(page: Page): Promise<LoginPreview | null> {
  try {
    let screenshot: Buffer | null = null;

    for (const selector of qrLoginReadySelectors) {
      const locator = page.locator(selector);
      const count = await locator.count();
      for (let index = 0; index < count; index += 1) {
        const candidate = locator.nth(index);
        if (!(await candidate.isVisible().catch(() => false))) {
          continue;
        }

        screenshot = await candidate.screenshot({ type: "png" }).catch(() => null);
        if (screenshot) {
          break;
        }
      }

      if (screenshot) {
        break;
      }
    }

    screenshot ??= await page.screenshot({ type: "png", fullPage: false });
    return {
      imageDataUrl: `data:image/png;base64,${screenshot.toString("base64")}`,
      capturedAt: new Date().toISOString(),
      pageUrl: page.url()
    };
  } catch {
    return null;
  }
}

async function navigateToCreator(page: Page, creatorUrl: string) {
  try {
    await page.goto(creatorUrl, { waitUntil: "domcontentloaded", timeout: 20_000 });
  } catch {
    // The creator site can keep long-polling resources open. Keep the current page state
    // so the caller can still return a login screenshot instead of timing out the API.
  }
}

function buildAccountDetail(
  repo: DraftRepository,
  accountId: string,
  loginPreview?: LoginPreview | null
): AccountDetail {
  const account = repo.getAccount(accountId);
  if (!account) {
    throw new Error("Account not found");
  }

  return {
    ...account,
    persona: repo.getAccountPersona(account.id),
    latestCheck: repo.listAccountProfileChecks(account.id)[0] ?? null,
    loginPreview
  };
}

function syncAccountStatus(repo: DraftRepository, accountId: string, status: AccountProfileCheckStatus) {
  const account = repo.getAccount(accountId);
  if (!account) {
    throw new Error("Account not found");
  }

  if (status === "ok" && account.status !== "active") {
    repo.updateAccount(accountId, { ...account, status: "active" });
  }

  if (status === "expired" && account.status !== "login_expired") {
    repo.updateAccount(accountId, { ...account, status: "login_expired" });
  }
}

export function createAccountLoginManager(repo: DraftRepository, config: AppConfig) {
  const loginPageSessions = new Map<string, LoginPageSession>();

  async function getLoginPage(profileKey: string) {
    const existing = loginPageSessions.get(profileKey);
    if (existing && !existing.page.isClosed()) {
      return existing;
    }

    const context = await launchPublisherContext(config, profileKey);
    const page = await context.newPage();
    const session = { page, navigated: false };
    loginPageSessions.set(profileKey, session);
    return session;
  }

  async function runLoginAction(accountId: string, action: LoginAction): Promise<AccountDetail> {
    const account = repo.getAccount(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    if (action === "rebind") {
      loginPageSessions.delete(account.profileKey);
      await closePublisherContext(config, account.profileKey);
    }

    const session = await getLoginPage(account.profileKey);
    const { page } = session;

    if (!session.navigated || action === "open" || action === "rebind") {
      await navigateToCreator(page, config.creatorUrl);
      session.navigated = true;
    }
    await preferQrLoginMode(page);
    const status = await detectLoginState(page);
    const loginPreview = status === "ok" ? null : await captureLoginPreview(page);
    const message = messageForAction(action, status);
    repo.recordAccountProfileCheck(account.id, status, message);
    syncAccountStatus(repo, account.id, status);
    return buildAccountDetail(repo, account.id, loginPreview);
  }

  return {
    openLogin: (accountId: string) => runLoginAction(accountId, "open"),
    checkLogin: (accountId: string) => runLoginAction(accountId, "check"),
    rebindLogin: (accountId: string) => runLoginAction(accountId, "rebind")
  };
}
