import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright";

import { fillCreatorPage } from "../../src/server/automation/publisher";

describe("publisher", () => {
  let browser: Browser;
  let context: BrowserContext;

  beforeAll(async () => {
    browser = await chromium.launch();
    context = await browser.newContext();
  }, 30_000);

  afterAll(async () => {
    await context.close();
    await browser.close();
  }, 30_000);

  it("fills a mock creator page and does not click publish", async () => {
    const page = await context.newPage();
    await page.setContent(`
      <html>
        <body>
          <input aria-label="标题" data-testid="title-hidden" style="display:none" value="hidden-title" />
          <textarea aria-label="正文" data-testid="body-hidden" style="display:none">hidden-body</textarea>
          <input aria-label="标签" data-testid="tags-hidden" style="display:none" value="#hidden-tag" />
          <input aria-label="标题" data-testid="title-visible" />
          <input aria-label="标签" data-testid="tags-visible" />
          <input aria-label="图片上传" type="file" multiple />
          <textarea aria-label="正文" data-testid="body-visible"></textarea>
          <button data-testid="publish">发布</button>
          <script>
            window.publishClicked = 0;
            document.querySelector("[data-testid='publish']").addEventListener("click", () => {
              window.publishClicked += 1;
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_1",
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "通勤包这样选",
      titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      imagePaths: [],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.locator("[data-testid='title-hidden']").inputValue()).resolves.toBe("hidden-title");
    await expect(page.locator("[data-testid='body-hidden']").inputValue()).resolves.toBe("hidden-body");
    await expect(page.locator("[data-testid='tags-hidden']").inputValue()).resolves.toBe("#hidden-tag");
    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe("通勤包这样选");
    await expect(page.locator("[data-testid='body-visible']").inputValue()).resolves.toBe("正文内容");
    await expect(page.locator("[data-testid='tags-visible']").inputValue()).resolves.toBe("#通勤 #包包推荐");
    await expect(page.locator("[data-testid='publish']").isVisible()).resolves.toBe(true);
    await expect(page.evaluate(() => (window as { publishClicked?: number }).publishClicked)).resolves.toBe(0);

    await page.close();
  }, 15_000);

  it("uploads images before filling fields that appear after upload", async () => {
    const page = await context.newPage();
    const imagePath = path.join(os.tmpdir(), "xhs-publisher-test-image.png");
    fs.writeFileSync(imagePath, "fake-image");

    await page.setContent(`
      <html>
        <body>
          <input aria-label="图片上传" type="file" multiple />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            const fileInput = document.querySelector("input[type='file']");
            fileInput.addEventListener("change", () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='tags-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_2",
      topic: "五一去上海旅游",
      template: "auto",
      selectedTitle: "上海三天两夜不踩雷",
      titleOptions: ["上海三天两夜不踩雷", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["上海", "五一攻略"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认门票"],
      imagePaths: [imagePath],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe(
      "上海三天两夜不踩雷"
    );
    await expect(page.locator("[data-testid='body-visible']").inputValue()).resolves.toBe("正文内容");
    await expect(page.locator("[data-testid='tags-visible']").inputValue()).resolves.toBe(
      "#上海 #五一攻略"
    );

    fs.unlinkSync(imagePath);
    await page.close();
  }, 15_000);

  it("switches to long-form mode when no images are provided", async () => {
    const page = await context.newPage();
    await page.setContent(`
      <html>
        <body>
          <button type="button" data-testid="long-form-tab">写长文</button>
          <input aria-label="图片上传" type="file" multiple />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            document.querySelector("[data-testid='long-form-tab']").addEventListener("click", () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='tags-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_3",
      topic: "五一去上海旅游",
      template: "auto",
      selectedTitle: "上海三天两夜不踩雷",
      titleOptions: ["上海三天两夜不踩雷", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["上海", "五一攻略"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认门票"],
      imagePaths: [],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe(
      "上海三天两夜不踩雷"
    );
    await expect(page.locator("[data-testid='body-visible']").inputValue()).resolves.toBe("正文内容");
    await expect(page.locator("[data-testid='tags-visible']").inputValue()).resolves.toBe(
      "#上海 #五一攻略"
    );

    await page.close();
  }, 15_000);

  it("clicks the long-form tab container instead of the nested title span", async () => {
    const page = await context.newPage();
    await page.setContent(`
      <html>
        <body>
          <div class="creator-tab" data-testid="long-form-tab">
            <span class="title">写长文</span>
          </div>
          <input aria-label="图片上传" type="file" multiple />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            document.querySelector("[data-testid='long-form-tab']").addEventListener("click", () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_4",
      topic: "五一去上海旅游",
      template: "auto",
      selectedTitle: "上海三天两夜不踩雷",
      titleOptions: ["上海三天两夜不踩雷", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["上海", "五一攻略"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认门票"],
      imagePaths: [],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe(
      "上海三天两夜不踩雷"
    );
    await expect(page.locator("[data-testid='body-visible']").inputValue()).resolves.toBe("正文内容");

    await page.close();
  }, 15_000);

  it("enters the long-form editor through the new creation step", async () => {
    const page = await context.newPage();
    await page.setContent(`
      <html>
        <body>
          <div class="creator-tab" data-testid="long-form-tab">
            <span class="title">写长文</span>
          </div>
          <button type="button" data-testid="new-long-form" style="display:none">新的创作</button>
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            document.querySelector("[data-testid='long-form-tab']").addEventListener("click", () => {
              document.querySelector("[data-testid='new-long-form']").style.display = "block";
            });
            document.querySelector("[data-testid='new-long-form']").addEventListener("click", () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_5",
      topic: "五一去上海旅游",
      template: "auto",
      selectedTitle: "上海三天两夜不踩雷",
      titleOptions: ["上海三天两夜不踩雷", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["上海", "五一攻略"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认门票"],
      imagePaths: [],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe(
      "上海三天两夜不踩雷"
    );
    await expect(page.locator("[data-testid='body-visible']").inputValue()).resolves.toBe("正文内容");

    await page.close();
  }, 15_000);
});
