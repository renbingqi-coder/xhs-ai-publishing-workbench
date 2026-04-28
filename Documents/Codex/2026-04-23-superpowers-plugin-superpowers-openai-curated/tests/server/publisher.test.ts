import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright";

import { fillCreatorPage, resolveBrowserProfileDir } from "../../src/server/automation/publisher";

describe("publisher", () => {
  let browser: Browser;
  let context: BrowserContext;

  beforeAll(async () => {
    browser = await chromium.launch();
    context = await browser.newContext();
  }, 60_000);

  afterAll(async () => {
    await context.close();
    await browser.close();
  }, 60_000);

  it("resolves an account-specific browser profile directory", () => {
    const profileDir = resolveBrowserProfileDir(
      {
        port: 4317,
        host: "127.0.0.1",
        databasePath: "/tmp/test.db",
        uploadsDir: "/tmp/uploads",
        debugDir: "/tmp/debug",
        frontendDistDir: undefined,
        browserProfileDir: "/tmp/browser-profile",
        browserProfileRootDir: "/tmp/browser-profile",
        browserHeadless: false,
        matrixSchedulerIntervalMs: 30_000,
        creatorUrl: "https://creator.xiaohongshu.com/publish/publish",
        openaiApiKey: "",
        openaiBaseUrl: "https://api.deepseek.com/v1",
        openaiModel: "deepseek-chat"
      },
      "shop-a"
    );

    expect(profileDir).toBe(path.resolve("/tmp/browser-profile", "shop-a"));
  });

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

  it("waits for image upload completion before publishing image drafts", async () => {
    const page = await context.newPage();
    const imagePath = path.join(os.tmpdir(), "xhs-publisher-publish-after-upload.png");
    fs.writeFileSync(imagePath, "fake-image");

    await page.setContent(`
      <html>
        <body>
          <button type="button" data-testid="image-tab">上传图文</button>
          <input aria-label="图片上传" type="file" accept="image/*" data-testid="image-file" />
          <div data-testid="uploading-indicator">上传中</div>
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <button type="button" data-testid="publish-button">发布</button>
          <div data-testid="publish-success" style="display:none">发布成功</div>
          <script>
            window.publishClicked = 0;
            window.publishClickedBeforeUploadReady = false;
            window.uploadReady = false;

            const revealEditor = () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='tags-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            };

            document.querySelector("[data-testid='image-file']").addEventListener("change", () => {
              revealEditor();
              setTimeout(() => {
                window.uploadReady = true;
                document.querySelector("[data-testid='uploading-indicator']").style.display = "none";
              }, 800);
            });

            document.querySelector("[data-testid='publish-button']").addEventListener("click", () => {
              window.publishClicked += 1;
              if (!window.uploadReady) {
                window.publishClickedBeforeUploadReady = true;
                return;
              }
              document.querySelector("[data-testid='publish-success']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(
      page,
      {
        id: "draft_image_publish_wait",
        topic: "五一去上海旅游",
        template: "auto",
        selectedTitle: "五一南京特种兵攻略！3天2夜不踩雷路线冲呀",
        titleOptions: ["五一南京特种兵攻略！3天2夜不踩雷路线冲呀", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["上海", "五一攻略"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认门票"],
        imagePaths: [imagePath],
        status: "ready",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      { publish: true }
    );

    await expect(page.evaluate(() => (window as { publishClicked?: number }).publishClicked)).resolves.toBe(1);
    await expect(
      page.evaluate(() => (window as { publishClickedBeforeUploadReady?: boolean }).publishClickedBeforeUploadReady)
    ).resolves.toBe(false);
    await expect(page.locator("[data-testid='publish-success']").isVisible()).resolves.toBe(true);

    fs.unlinkSync(imagePath);
    await page.close();
  }, 15_000);

  it("retries the publish click when the first click does not leave the publish page", async () => {
    const page = await context.newPage();
    const imagePath = path.join(os.tmpdir(), "xhs-publisher-retry-publish-click.png");
    fs.writeFileSync(imagePath, "fake-image");

    await page.setContent(`
      <html>
        <body>
          <button type="button" data-testid="image-tab">上传图文</button>
          <input aria-label="图片上传" type="file" accept="image/*" data-testid="image-file" />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <button type="button" data-testid="publish-button">发布</button>
          <div data-testid="publish-success" style="display:none">发布成功</div>
          <script>
            window.publishClicked = 0;

            const revealEditor = () => {
              document.querySelector("[data-testid='title-visible']").style.display = "block";
              document.querySelector("[data-testid='tags-visible']").style.display = "block";
              document.querySelector("[data-testid='body-visible']").style.display = "block";
            };

            document.querySelector("[data-testid='image-file']").addEventListener("change", () => {
              revealEditor();
            });

            document.querySelector("[data-testid='publish-button']").addEventListener("click", () => {
              window.publishClicked += 1;
              if (window.publishClicked < 2) {
                return;
              }
              document.querySelector("[data-testid='publish-success']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(
      page,
      {
        id: "draft_retry_publish_click",
        topic: "五一去上海旅游",
        template: "auto",
        selectedTitle: "五一人少景美小众地",
        titleOptions: ["五一人少景美小众地", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["上海", "五一攻略"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认门票"],
        imagePaths: [imagePath],
        status: "ready",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      { publish: true }
    );

    await expect(page.evaluate(() => (window as { publishClicked?: number }).publishClicked)).resolves.toBe(2);
    await expect(page.locator("[data-testid='publish-success']").isVisible()).resolves.toBe(true);

    fs.unlinkSync(imagePath);
    await page.close();
  }, 20_000);

  it("switches to the image tab before uploading image drafts", async () => {
    const page = await context.newPage();
    const imagePath = path.join(os.tmpdir(), "xhs-publisher-tab-switch-test-image.png");
    fs.writeFileSync(imagePath, "fake-image");

    await page.setContent(`
      <html>
        <body>
          <button type="button" data-testid="video-tab">上传视频</button>
          <button type="button" data-testid="image-tab">上传图文</button>
          <input
            aria-label="图片上传"
            type="file"
            accept="video/*"
            data-testid="video-file"
          />
          <input
            aria-label="图片上传"
            type="file"
            accept="image/*"
            data-testid="image-file"
            style="display:none"
          />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            window.selectedTab = "video";
            window.uploadTarget = "";
            const videoInput = document.querySelector("[data-testid='video-file']");
            const imageInput = document.querySelector("[data-testid='image-file']");
            const titleInput = document.querySelector("[data-testid='title-visible']");
            const tagsInput = document.querySelector("[data-testid='tags-visible']");
            const bodyInput = document.querySelector("[data-testid='body-visible']");

            function revealEditor() {
              titleInput.style.display = "block";
              tagsInput.style.display = "block";
              bodyInput.style.display = "block";
            }

            document.querySelector("[data-testid='video-tab']").addEventListener("click", () => {
              window.selectedTab = "video";
              videoInput.style.display = "block";
              imageInput.style.display = "none";
            });

            document.querySelector("[data-testid='image-tab']").addEventListener("click", () => {
              window.selectedTab = "image";
              videoInput.style.display = "none";
              imageInput.style.display = "block";
            });

            videoInput.addEventListener("change", () => {
              window.uploadTarget = "video";
              revealEditor();
            });

            imageInput.addEventListener("change", () => {
              window.uploadTarget = "image";
              revealEditor();
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_image_tab",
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

    await expect(page.evaluate(() => (window as { selectedTab?: string }).selectedTab)).resolves.toBe(
      "image"
    );
    await expect(page.evaluate(() => (window as { uploadTarget?: string }).uploadTarget)).resolves.toBe(
      "image"
    );
    await expect(page.locator("[data-testid='title-visible']").inputValue()).resolves.toBe(
      "上海三天两夜不踩雷"
    );

    fs.unlinkSync(imagePath);
    await page.close();
  }, 15_000);

  it("prefers an in-viewport image tab when offscreen clones are also visible", async () => {
    const page = await context.newPage();
    const imagePath = path.join(os.tmpdir(), "xhs-publisher-in-viewport-image-tab-test.jpg");
    fs.writeFileSync(imagePath, "fake-image");

    await page.setViewportSize({ width: 800, height: 600 });
    await page.setContent(`
      <html>
        <body style="margin:0">
          <div
            class="creator-tab"
            data-testid="image-tab-offscreen"
            style="position:absolute; left:-2000px; top:0; width:120px; height:40px;"
          >
            上传图文
          </div>
          <div
            class="creator-tab"
            data-testid="image-tab-visible"
            style="width:120px; height:40px; margin:32px;"
          >
            上传图文
          </div>
          <input
            aria-label="图片上传"
            type="file"
            accept="image/*"
            data-testid="image-file"
            style="display:none"
          />
          <input aria-label="标题" data-testid="title-visible" style="display:none" />
          <input aria-label="标签" data-testid="tags-visible" style="display:none" />
          <textarea aria-label="正文" data-testid="body-visible" style="display:none"></textarea>
          <script>
            window.clickedTab = "";
            const imageInput = document.querySelector("[data-testid='image-file']");
            const titleInput = document.querySelector("[data-testid='title-visible']");
            const tagsInput = document.querySelector("[data-testid='tags-visible']");
            const bodyInput = document.querySelector("[data-testid='body-visible']");

            function revealEditor() {
              titleInput.style.display = "block";
              tagsInput.style.display = "block";
              bodyInput.style.display = "block";
            }

            document.querySelector("[data-testid='image-tab-offscreen']").addEventListener("click", () => {
              window.clickedTab = "offscreen";
              imageInput.style.display = "block";
            });

            document.querySelector("[data-testid='image-tab-visible']").addEventListener("click", () => {
              window.clickedTab = "visible";
              imageInput.style.display = "block";
            });

            imageInput.addEventListener("change", revealEditor);
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(page, {
      id: "draft_image_tab_viewport",
      topic: "五一南京出行计划",
      template: "auto",
      selectedTitle: "五一南京特种兵攻略！3天2夜不踩雷路线",
      titleOptions: ["五一南京特种兵攻略！3天2夜不踩雷路线", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["南京旅游", "五一出行"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认景点开放时间"],
      imagePaths: [imagePath],
      status: "ready",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    await expect(page.evaluate(() => (window as { clickedTab?: string }).clickedTab)).resolves.toBe(
      "visible"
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

  it("advances long-form drafts to the publish page and clicks publish when requested", async () => {
    const page = await context.newPage();
    await page.setContent(`
      <html>
        <body>
          <button type="button" data-testid="sidebar-publish">发布笔记</button>
          <div class="creator-tab" data-testid="long-form-tab">
            <span class="title">写长文</span>
          </div>
          <button type="button" data-testid="new-long-form" style="display:none">新的创作</button>
          <input aria-label="标题" data-testid="editor-title" style="display:none" />
          <textarea aria-label="正文" data-testid="editor-body" style="display:none"></textarea>
          <button type="button" data-testid="format-button" style="display:none">一键排版</button>
          <div data-testid="template-stage" style="display:none">
            <button type="button" data-testid="next-step">下一步</button>
          </div>
          <input placeholder="填写标题会有更多赞哦" data-testid="publish-title" style="display:none" />
          <div contenteditable="true" data-testid="publish-body" style="display:none"></div>
          <button type="button" data-testid="publish-button" style="display:none">发布</button>
          <div data-testid="publish-success" style="display:none">发布成功</div>
          <script>
            window.publishClicked = 0;
            window.nextStepClicked = 0;
            window.sidebarPublishClicked = 0;

            document.querySelector("[data-testid='sidebar-publish']").addEventListener("click", () => {
              window.sidebarPublishClicked += 1;
            });

            document.querySelector("[data-testid='long-form-tab']").addEventListener("click", () => {
              document.querySelector("[data-testid='new-long-form']").style.display = "block";
            });

            document.querySelector("[data-testid='new-long-form']").addEventListener("click", () => {
              document.querySelector("[data-testid='editor-title']").style.display = "block";
              document.querySelector("[data-testid='editor-body']").style.display = "block";
              document.querySelector("[data-testid='format-button']").style.display = "block";
            });

            document.querySelector("[data-testid='format-button']").addEventListener("click", () => {
              document.querySelector("[data-testid='template-stage']").style.display = "block";
            });

            document.querySelector("[data-testid='next-step']").addEventListener("click", () => {
              window.nextStepClicked += 1;
              document.querySelector("[data-testid='editor-title']").style.display = "none";
              document.querySelector("[data-testid='editor-body']").style.display = "none";
              document.querySelector("[data-testid='format-button']").style.display = "none";
              document.querySelector("[data-testid='template-stage']").style.display = "none";
              document.querySelector("[data-testid='publish-title']").style.display = "block";
              document.querySelector("[data-testid='publish-body']").style.display = "block";
              document.querySelector("[data-testid='publish-body']").textContent = "保留原正文";
              document.querySelector("[data-testid='publish-button']").style.display = "block";
            });

            document.querySelector("[data-testid='publish-button']").addEventListener("click", () => {
              window.publishClicked += 1;
              document.querySelector("[data-testid='publish-success']").style.display = "block";
            });
          </script>
        </body>
      </html>
    `);

    await fillCreatorPage(
      page,
      {
        id: "draft_publish_long_form",
        topic: "五一出行",
        template: "auto",
        selectedTitle: "五一出行必备清单！这些坑我帮你踩过了",
        titleOptions: ["五一出行必备清单！这些坑我帮你踩过了", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["五一", "出行攻略"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认营业时间"],
        imagePaths: [],
        status: "ready",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      { publish: true }
    );

    await expect(page.evaluate(() => (window as { nextStepClicked?: number }).nextStepClicked)).resolves.toBe(1);
    await expect(Array.from(await page.locator("[data-testid='publish-title']").inputValue()).length).toBeLessThanOrEqual(20);
    await expect(page.locator("[data-testid='publish-body']").textContent()).resolves.toContain("正文内容");
    await expect(page.locator("[data-testid='publish-body']").textContent()).resolves.toContain("#五一 #出行攻略");
    await expect(page.evaluate(() => (window as { sidebarPublishClicked?: number }).sidebarPublishClicked)).resolves.toBe(0);
    await expect(page.evaluate(() => (window as { publishClicked?: number }).publishClicked)).resolves.toBe(1);
    await expect(page.locator("[data-testid='publish-success']").isVisible()).resolves.toBe(true);

    await page.close();
  }, 15_000);
});
