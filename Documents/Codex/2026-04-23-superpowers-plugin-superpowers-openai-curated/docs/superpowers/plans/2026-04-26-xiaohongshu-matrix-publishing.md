# Xiaohongshu Matrix Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a matrix publishing center with account pool management, per-account personas, batch job generation, staggered scheduling, mixed auto/review publishing, and run history on top of the existing single-draft workbench.

**Architecture:** Extend the existing SQLite repository and shared schemas with matrix entities, then add a small matrix service layer that generates one draft per account and a polling scheduler that publishes due items sequentially. Keep the current draft/publisher core as the execution engine by teaching it to launch per-account browser profiles and layering new React views plus API endpoints around it.

**Tech Stack:** TypeScript, React, Express, better-sqlite3, Playwright, Zod, Vitest, Testing Library, Supertest.

---

## File Structure

- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`: add account, persona, matrix job, matrix item, and matrix summary schemas.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/db/connection.ts`: add new SQLite tables and indexes for matrix entities.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/drafts/draftRepository.ts`: expand the repository with account, persona, matrix job/item, and review/run queries.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/ai/prompt.ts`: add persona-aware prompt builder for matrix drafts.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/ai/generator.ts`: add matrix draft generation helper that reuses the completion client.
- Create `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/matrix/service.ts`: create jobs, generate per-account drafts, approve/reject items, and expose list/query helpers.
- Create `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/matrix/scheduler.ts`: poll due items and publish them sequentially.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/automation/publisher.ts`: support account-specific browser profile directories and reusable login checks.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`: add matrix scheduler interval and browser profile root config.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`: add account and matrix routes.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`: wire the matrix service and scheduler.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`: add typed matrix/account API helpers.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`: add matrix views, forms, review queue, and run history.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/styles.css`: style the matrix workspace, account cards, and queue tables.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`: document matrix publishing flow and account profile expectations.
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/shared/schemas.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/draftRepository.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/generator.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/publisher.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Test `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`

### Task 1: Add schema coverage for matrix entities

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/shared/schemas.test.ts`

- [ ] **Step 1: Write failing shared-schema tests**

Add tests that lock the new enums and parsing behavior:

```ts
expect(accountPublishModeSchema.options).toEqual(["auto", "review"]);
expect(matrixJobStatusSchema.options).toEqual([
  "drafting",
  "scheduled",
  "running",
  "completed",
  "partial_failed",
  "failed"
]);

const parsed = createMatrixJobSchema.parse({
  topic: "五一去上海",
  accountIds: ["acc-1", "acc-2"],
  imagePaths: ["/tmp/a.png"],
  windowStart: "2026-04-26T10:00:00.000Z",
  windowEnd: "2026-04-26T14:00:00.000Z"
});

expect(parsed.accountIds).toHaveLength(2);
```

- [ ] **Step 2: Run the focused shared-schema test to verify it fails**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/shared/schemas.test.ts`
Expected: FAIL because the matrix schemas do not exist yet.

- [ ] **Step 3: Add matrix schemas**

Add Zod models for:

```ts
export const accountPublishModeSchema = z.enum(["auto", "review"]);
export const accountStatusSchema = z.enum(["active", "paused", "login_expired"]);
export const matrixJobStatusSchema = z.enum(["drafting", "scheduled", "running", "completed", "partial_failed", "failed"]);
export const matrixReviewStatusSchema = z.enum(["not_required", "pending", "approved", "rejected", "expired"]);
export const matrixRunStatusSchema = z.enum(["queued", "running", "succeeded", "failed", "skipped"]);
```

Then add typed payloads for accounts, personas, matrix jobs, matrix items, review actions, and dashboard responses.

- [ ] **Step 4: Re-run the focused shared-schema test**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/shared/schemas.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/schemas.ts tests/shared/schemas.test.ts
git commit -m "feat: add matrix publishing schemas"
```

### Task 2: Extend SQLite storage and repository APIs

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/db/connection.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/drafts/draftRepository.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/draftRepository.test.ts`

- [ ] **Step 1: Write failing repository tests**

Cover:

```ts
const account = repo.createAccount({
  name: "探店号 A",
  profileKey: "shop-a",
  publishMode: "review",
  defaultWindowStart: "18:00",
  defaultWindowEnd: "22:00",
  notes: ""
});

repo.upsertAccountPersona(account.id, {
  tone: "像本地闺蜜分享",
  audience: "上海周末出门人群",
  styleRules: ["先给结论", "保留避坑"],
  bannedPhrases: ["全网最低价"],
  tagPreferences: ["上海探店", "周末去处"],
  promptTemplate: "先写体验，再写建议"
});

const job = repo.createMatrixJob({
  topic: "五一上海两日游",
  sourceBrief: "主打吃喝玩乐",
  imagePaths: ["/tmp/a.png"],
  windowStart: "2026-04-26T10:00:00.000Z",
  windowEnd: "2026-04-26T14:00:00.000Z"
});
```

Assert account persistence, persona lookup, job creation, item status transitions, due-item queries, and review queues.

- [ ] **Step 2: Run the focused repository test to verify it fails**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/draftRepository.test.ts`
Expected: FAIL because the new tables and repo methods are missing.

- [ ] **Step 3: Add SQLite tables and indexes**

Create:

```sql
CREATE TABLE IF NOT EXISTS accounts (...);
CREATE TABLE IF NOT EXISTS account_personas (...);
CREATE TABLE IF NOT EXISTS account_profile_checks (...);
CREATE TABLE IF NOT EXISTS matrix_jobs (...);
CREATE TABLE IF NOT EXISTS matrix_job_items (...);
CREATE INDEX IF NOT EXISTS matrix_job_items_due_idx
  ON matrix_job_items(run_status, planned_publish_at);
```

- [ ] **Step 4: Add repository methods**

Implement repository helpers for:

```ts
createAccount(input)
updateAccount(id, input)
listAccounts()
getAccount(id)
upsertAccountPersona(accountId, input)
createMatrixJob(input)
createMatrixJobItem(input)
listMatrixJobs()
listMatrixJobItems(jobId)
listReviewQueue()
listDueMatrixItems(nowIso)
approveMatrixItem(itemId)
rejectMatrixItem(itemId)
markMatrixItemRunState(itemId, patch)
```

Keep the draft repository name for now, but group matrix helpers in a dedicated section inside the file.

- [ ] **Step 5: Re-run the focused repository test**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/draftRepository.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/server/db/connection.ts src/server/drafts/draftRepository.ts tests/server/draftRepository.test.ts
git commit -m "feat: persist matrix publishing entities"
```

### Task 3: Add matrix generation, scheduling, and per-account browser profiles

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/ai/prompt.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/ai/generator.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/automation/publisher.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`
- Create: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/matrix/service.ts`
- Create: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/matrix/scheduler.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/generator.test.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/publisher.test.ts`

- [ ] **Step 1: Write failing service and publisher tests**

Add generator coverage for persona-aware prompts:

```ts
const prompt = buildMatrixPrompt({
  topic: "五一去上海旅游",
  template: "local",
  persona: {
    tone: "像精致上海女生",
    audience: "周末城市漫游人群",
    styleRules: ["避坑优先"],
    bannedPhrases: ["闭眼冲"],
    tagPreferences: ["上海旅游"]
  }
});

expect(prompt).toContain("像精致上海女生");
expect(prompt).toContain("闭眼冲");
```

Add publisher coverage for account-specific profile directories:

```ts
await launchPublisherContext({
  ...config,
  browserProfileDir: "/tmp/base",
  browserProfileRootDir: "/tmp/base",
}, "shop-a");

expect(launchPersistentContextMock).toHaveBeenCalledWith(
  expect.stringContaining("/tmp/base/shop-a"),
  expect.any(Object)
);
```

- [ ] **Step 2: Run the focused generator and publisher tests to verify they fail**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/generator.test.ts tests/server/publisher.test.ts`
Expected: FAIL because matrix prompt builders, scheduler, and profile-specific publisher contexts do not exist.

- [ ] **Step 3: Add persona-aware prompt and generation helpers**

Implement:

```ts
export function buildMatrixPrompt(input: MatrixPromptInput) {
  return `
账号人设语气：${input.persona.tone}
目标受众：${input.persona.audience}
表达规则：${input.persona.styleRules.join(" / ")}
禁用表达：${input.persona.bannedPhrases.join(" / ")}
标签偏好：${input.persona.tagPreferences.join(" ")}
`;
}
```

Then add `generateMatrixNote(input, client)` that reuses the existing JSON repair flow.

- [ ] **Step 4: Add matrix service and scheduler**

Create a service that:

```ts
createMatrixJob(input)
generateMatrixItems(jobId)
approveMatrixItem(itemId)
rejectMatrixItem(itemId)
retryMatrixItem(itemId)
listDashboard()
```

Create a scheduler that polls due queued items, marks them `running`, publishes one item at a time, and writes the result back to the repository.

- [ ] **Step 5: Refactor publisher for account profiles**

Replace the single global context with a profile-keyed context map and add:

```ts
resolveBrowserProfileDir(config, profileKey)
launchPublisherContext(config, profileKey?)
checkCreatorLogin(profileKey?)
```

Keep the existing single-account behavior by treating an omitted `profileKey` as the legacy default profile.

- [ ] **Step 6: Re-run the focused generator and publisher tests**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/generator.test.ts tests/server/publisher.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/server/ai/prompt.ts src/server/ai/generator.ts src/server/automation/publisher.ts src/server/config.ts src/server/matrix/service.ts src/server/matrix/scheduler.ts tests/server/generator.test.ts tests/server/publisher.test.ts
git commit -m "feat: add matrix generation and scheduling core"
```

### Task 4: Add HTTP APIs for accounts, matrix jobs, reviews, and runs

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`

- [ ] **Step 1: Write failing API tests**

Add tests for:

```ts
await request(app).post("/api/accounts").send({
  name: "探店号 A",
  profileKey: "shop-a",
  publishMode: "review",
  defaultWindowStart: "18:00",
  defaultWindowEnd: "22:00",
  notes: ""
}).expect(201);

await request(app).post("/api/matrix-jobs").send({
  topic: "五一上海两日游",
  sourceBrief: "吃喝玩乐",
  accountIds: [account.id],
  imagePaths: [],
  windowStart: "2026-04-26T10:00:00.000Z",
  windowEnd: "2026-04-26T14:00:00.000Z"
}).expect(201);

await request(app).post(`/api/matrix-items/${item.id}/approve`).expect(200);
```

- [ ] **Step 2: Run the focused app test to verify it fails**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/app.test.ts`
Expected: FAIL because the account and matrix routes do not exist yet.

- [ ] **Step 3: Add API dependencies and routes**

Expose:

```ts
GET /api/accounts
POST /api/accounts
PATCH /api/accounts/:id
POST /api/accounts/:id/check-login
GET /api/matrix-jobs
POST /api/matrix-jobs
GET /api/matrix-jobs/:id/items
GET /api/matrix-review-queue
POST /api/matrix-items/:id/approve
POST /api/matrix-items/:id/reject
POST /api/matrix-items/:id/retry
GET /api/matrix-runs
```

Wire the matrix service and scheduler in `src/server/index.ts`.

- [ ] **Step 4: Re-run the focused app test**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/server/app.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/http/app.ts src/server/index.ts tests/server/app.test.ts
git commit -m "feat: add matrix publishing APIs"
```

### Task 5: Add matrix client API and UI views

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/styles.css`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`

- [ ] **Step 1: Write failing client tests**

Add API tests for the new endpoints and App tests for:

```ts
render(<App />);
expect(screen.getByRole("tab", { name: "矩阵发布" })).toBeInTheDocument();

await user.click(screen.getByRole("tab", { name: "账号池" }));
await user.type(screen.getByLabelText("账号名称"), "探店号 A");
await user.click(screen.getByRole("button", { name: "保存账号" }));

await user.click(screen.getByRole("tab", { name: "矩阵任务" }));
await user.type(screen.getByLabelText("主题 / Brief"), "五一上海两日游");
await user.click(screen.getByRole("button", { name: "生成矩阵任务" }));
```

Assert that review items render and approval buttons call the right API helpers.

- [ ] **Step 2: Run the focused client tests to verify they fail**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/client/api.test.ts tests/client/App.test.tsx`
Expected: FAIL because the matrix API helpers and UI do not exist yet.

- [ ] **Step 3: Add typed client API helpers**

Implement helpers such as:

```ts
listAccounts()
saveAccount(input)
checkAccountLogin(id)
createMatrixJob(input)
listMatrixReviewQueue()
approveMatrixItem(id)
rejectMatrixItem(id)
retryMatrixItem(id)
listMatrixRuns()
```

- [ ] **Step 4: Add matrix views to `App.tsx`**

Keep the current single-draft composer intact, and add a simple top-level segmented navigation:

```tsx
const views = ["单条发布", "矩阵发布", "账号池", "待审核", "运行记录"] as const;
```

Implement forms and list rendering for accounts, matrix jobs, review queue, and run history inside the existing component before splitting files.

- [ ] **Step 5: Add styles and reload data flows**

Style account cards, matrix item lists, queue badges, and view tabs in `styles.css`. Refresh the affected lists after save/approve/retry actions instead of introducing a global state library.

- [ ] **Step 6: Re-run the focused client tests**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/client/api.test.ts tests/client/App.test.tsx`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/client/api.ts src/client/App.tsx src/client/styles.css tests/client/api.test.ts tests/client/App.test.tsx
git commit -m "feat: add matrix publishing workspace"
```

### Task 6: Final verification, docs, and smoke testing

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`
- Verify only

- [ ] **Step 1: Update README**

Document:

```md
- Matrix publishing requires one browser profile per Xiaohongshu account.
- Review-mode accounts wait in the queue until you approve them.
- The scheduler publishes queued items one at a time inside the selected window.
```

- [ ] **Step 2: Run the full verification suite**

Run:

```bash
PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test
PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm run build
```

Expected: all tests pass and the production build succeeds.

- [ ] **Step 3: Run a local smoke test**

Start or reuse the dev server, open `http://127.0.0.1:5173`, and verify:

- the new top-level matrix navigation renders
- creating an account updates the account list
- creating a matrix job generates per-account items
- a review-mode item appears in the review queue

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: explain matrix publishing workflow"
```
