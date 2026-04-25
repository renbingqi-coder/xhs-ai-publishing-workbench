# DeepSeek Default Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch the workbench's default AI provider settings from OpenAI to DeepSeek without changing the existing API surface.

**Architecture:** Keep the current OpenAI-compatible client and environment variable names, but change the default base URL/model values and the user-facing docs that describe setup. Validate the change first with focused config tests, then with the existing full test/build pipeline and a live local API request.

**Tech Stack:** TypeScript, Express, OpenAI SDK, Vitest, Vite.

---

## File Structure

- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`: switch default base URL and model to DeepSeek.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/config.test.ts`: assert DeepSeek defaults.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/generator.test.ts`: update default config fixture to match DeepSeek defaults.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/.env.example`: document DeepSeek defaults.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`: explain DeepSeek-first local setup and OpenAI-compatible fallback.

### Task 1: Lock in failing tests for DeepSeek defaults

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/config.test.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/generator.test.ts`

- [ ] **Step 1: Write the failing config assertions**

Update `tests/server/config.test.ts` so the defaults expectation includes:

```ts
expect(config.openaiBaseUrl).toBe("https://api.deepseek.com/v1");
expect(config.openaiModel).toBe("deepseek-chat");
```

- [ ] **Step 2: Run the focused config test to verify it fails**

Run: `npm test -- tests/server/config.test.ts`
Expected: FAIL because `getConfig()` still returns OpenAI defaults.

- [ ] **Step 3: Update the generator fixture to the new defaults**

Update the `AppConfig` fixture in `tests/server/generator.test.ts` to:

```ts
openaiBaseUrl: "https://api.deepseek.com/v1",
openaiModel: "deepseek-chat"
```

- [ ] **Step 4: Run the focused generator test**

Run: `npm test -- tests/server/generator.test.ts`
Expected: PASS or stay green, confirming the fixture matches the new baseline without changing behavior.

### Task 2: Implement the minimal DeepSeek default switch

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/.env.example`

- [ ] **Step 1: Change the server defaults**

Set `getConfig()` defaults in `src/server/config.ts` to:

```ts
openaiBaseUrl: env.OPENAI_BASE_URL ?? "https://api.deepseek.com/v1",
openaiModel: env.OPENAI_MODEL ?? "deepseek-chat"
```

- [ ] **Step 2: Update the sample environment file**

Set `.env.example` to:

```bash
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
```

- [ ] **Step 3: Re-run the focused config and generator tests**

Run: `npm test -- tests/server/config.test.ts tests/server/generator.test.ts`
Expected: PASS.

### Task 3: Align docs and verify the full app

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`

- [ ] **Step 1: Update setup docs**

Revise README startup instructions so they say DeepSeek is the default provider, mention copying `.env.example`, and explain that `OPENAI_*` env names are still used because the backend talks to any OpenAI-compatible API.

- [ ] **Step 2: Run the full verification suite**

Run:

```bash
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 3: Restart the dev server and send a live generation request**

Run:

```bash
lsof -ti tcp:4317 tcp:5173 | xargs -r kill
npm run dev
curl -sS -X POST http://127.0.0.1:4317/api/generate \
  -H 'content-type: application/json' \
  -d '{"topic":"五一去上海旅游","template":"auto"}'
```

Expected: a JSON draft response if `OPENAI_API_KEY` holds a valid DeepSeek key, otherwise a readable provider error from DeepSeek rather than the old OpenAI quota path.
