import { chromium } from "playwright";

import { fillCreatorPage } from "../../src/server/automation/publisher";

describe("publisher", () => {
  it("fills a mock creator page and does not click publish", async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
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

    await browser.close();
  });
});
