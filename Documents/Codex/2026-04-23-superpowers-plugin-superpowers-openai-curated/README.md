# 小红书 AI 发布工作台

本地网页工具：既支持单条小红书草稿生成与发布，也支持账号矩阵任务。你可以输入一句话主题生成单条草稿，或者维护多个账号和人设，批量生成矩阵任务并按时间窗口错峰排队。

## 使用

1. 安装依赖：

   ```bash
   npm install
   npm run playwright:install
   ```

2. 配置环境：

   ```bash
   cp .env.example .env
   ```

   默认已经按 DeepSeek 配好：

   - `OPENAI_BASE_URL=https://api.deepseek.com/v1`
   - `OPENAI_MODEL=deepseek-chat`
   - `UPLOADS_DIR=./data/uploads`

   只需要把你的 DeepSeek API key 填进 `OPENAI_API_KEY`。这里继续沿用 `OPENAI_*` 环境变量名，是因为后端使用的是 OpenAI-compatible SDK 接口，不限制具体 provider。默认后端地址是 `http://127.0.0.1:4317`。当前 Codex/ChatGPT 会话的隐藏凭证不会暴露给本地 Web 服务，不能直接当作 `OPENAI_API_KEY` 使用。

3. 启动：

   ```bash
   npm run dev
   ```

4. 打开：

   ```text
   http://127.0.0.1:5173
   ```

5. 选图发布：

   - 可以直接点页面里的 `选择图片`
   - 图片会先缓存到本地 `data/uploads`
   - 草稿里仍然保留图片路径文本框，方便手动调整或排查
   - 自动填充时，工具会使用这些本地缓存文件上传到小红书创作中心

6. 矩阵发布：

   - `账号池` 页面维护多个小红书账号、人设和发布模式
   - 每个账号应使用独立 `Profile Key`，工具会把不同账号的浏览器登录态分开存放
   - `矩阵发布` 页面一次创建多个账号的子任务
   - `待审核` 页面只显示需要人工放行的账号
   - 后台调度器会在给定时间窗口内串行错峰发布，避免多个账号同时抢浏览器

## 部署

如果要把它部署到一台 macOS 机器上并开机自启：

1. 安装依赖并准备 `.env`
2. 运行：

   ```bash
   npm run deploy:launchd
   ```

3. 这会做几件事：
   - 用生产模式构建前端
   - 生成并安装 `launchd` 启动项
   - 让 Express 同时托管前端 `dist` 和 `/api`
   - 默认监听 `0.0.0.0:4318`

4. 相关文件：
   - 启动脚本：[scripts/start-production.sh](/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/scripts/start-production.sh)
   - 安装脚本：[scripts/install-launchd.sh](/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/scripts/install-launchd.sh)
   - `launchd` 模板：[deployment/launchd/com.codex.xhs-matrix-publishing-center.plist.template](/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/deployment/launchd/com.codex.xhs-matrix-publishing-center.plist.template)

5. 日志位置：
   - `data/logs/launchd.stdout.log`
   - `data/logs/launchd.stderr.log`

说明：

- 生产构建会默认走同源 API，不再依赖开发环境里的 `127.0.0.1` Vite 代理。
- 部署到 Linux 云服务器时建议设置 `BROWSER_HEADLESS=true`，账号登录页会以截图预览的形式回到工作台，扫码后再点“检查登录状态”。
- 如果机器本身不直接持有公网 IP，或者上游有路由器 / 云防火墙 / NAT，仍然需要额外放通或做端口转发。

## 项目文档

- 技术总览（架构图、运行链路图、数据模型、关键接口、排查入口）：
  [docs/architecture/technical-overview.md](/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/docs/architecture/technical-overview.md)
- 这份总览里已经包含：
  - 单条发布链路
  - 矩阵调度链路
  - 账号池 / `Profile Key` 机制
  - 本地目录结构
  - 运行手册与扩展指南

## 边界

- 不保存小红书账号密码。
- 本地选择的图片会缓存到 `data/uploads`，该目录已被 Git 忽略；删除对应文件即可清理缓存图片。
- 为了复用网页版登录状态，Chromium 会把会话数据保存在本地 `data/browser-profile`。矩阵模式下，每个账号的 `Profile Key` 会对应一个子目录，该目录已被 Git 忽略；删除对应目录可清除某个账号的登录态。
- 不绕过登录、验证码、风控或平台限制。
- 单条模式支持“打开创作中心并填充”和“准备并发布”两条流程；矩阵模式会根据账号配置决定是自动发布还是进入待审核队列。
- AI 生成内容需要人工确认事实、价格、功效、活动和合规表达。
