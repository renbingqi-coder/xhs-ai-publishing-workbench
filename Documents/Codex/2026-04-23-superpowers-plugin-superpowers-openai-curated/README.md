# 小红书 AI 发布工作台

本地网页工具：输入一句话主题，AI 生成小红书笔记草稿，保存后可打开网页版创作中心并自动填充内容。工具停在发布前，需要人工检查和发布。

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

## 边界

- 不保存小红书账号密码。
- 本地选择的图片会缓存到 `data/uploads`，该目录已被 Git 忽略；删除对应文件即可清理缓存图片。
- 为了复用网页版登录状态，Chromium 会把会话数据保存在本地 `data/browser-profile`，该目录已被 Git 忽略；删除该目录可清除本工具保存的浏览器登录态。
- 不绕过登录、验证码、风控或平台限制。
- 不自动点击发布按钮。
- AI 生成内容需要人工确认事实、价格、功效、活动和合规表达。
