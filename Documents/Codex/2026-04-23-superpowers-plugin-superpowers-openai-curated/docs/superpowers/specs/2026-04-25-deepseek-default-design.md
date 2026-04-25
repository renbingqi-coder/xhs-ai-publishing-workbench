# DeepSeek 默认模型切换设计

日期：2026-04-25

## 背景

当前小红书 AI 发布工作台已经支持 OpenAI-compatible 接口，但默认配置和说明文档仍然以 OpenAI 为主。实际使用中，本地 OpenAI Platform 账号没有可用 API 额度，而用户明确希望直接改用国内可用的 DeepSeek 并由工具自行跑通。

## 目标

- 将本地工作台的默认 AI 提供方切换为 DeepSeek。
- 保持现有前后端接口、生成链路和测试结构不变。
- 让新用户复制 `.env.example` 后，默认只需填入 DeepSeek key 即可启动。
- 在文档中明确默认 provider 已改为 DeepSeek，并给出最小配置方法。

## 非目标

- 不新增多 provider 切换 UI。
- 不重写 AI 抽象层。
- 不改变草稿 schema、生成 prompt 或发布自动化行为。

## 设计

### 默认配置

- `OPENAI_BASE_URL` 默认值改为 `https://api.deepseek.com/v1`
- `OPENAI_MODEL` 默认值改为适合文案生成的 `deepseek-chat`
- 保持环境变量名不变，继续沿用现有 `OPENAI_*` 配置，以避免扩大改动范围

### 后端行为

- `src/server/config.ts` 的默认值同步切换为 DeepSeek
- `src/server/ai/generator.ts` 继续复用当前 OpenAI SDK 的兼容调用方式，不改请求结构
- 缺少 key 时的错误信息保留现状，只要求用户在 `.env` 中配置 `OPENAI_API_KEY`

### 文档

- `.env.example` 改为 DeepSeek 默认值
- `README.md` 的启动说明与故障排查改为优先说明 DeepSeek
- 保留“这是 OpenAI-compatible 接口”的背景说明，帮助以后接其他兼容 provider

## 测试策略

- 更新配置测试，验证默认 base URL 和 model 已切到 DeepSeek
- 更新生成器测试中的默认配置样例，避免继续依赖 OpenAI 默认值
- 运行全量测试和构建
- 使用本地服务发起一次真实 `POST /api/generate` 请求，确认链路在 DeepSeek 配置下可达

## 验收标准

- 未显式设置 `OPENAI_BASE_URL` / `OPENAI_MODEL` 时，服务读取到 DeepSeek 默认值
- `.env.example` 和 README 都把 DeepSeek 作为默认方案
- 现有测试和构建继续通过
- 本地“生成草稿”请求不再走 OpenAI 默认域名
