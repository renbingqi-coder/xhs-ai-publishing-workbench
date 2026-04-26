# Single-Draft Account Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Require the single-draft publishing flow to select one account from the account pool and publish through that account's browser profile.

**Architecture:** Load account options into the single-draft React view, gate publish actions on an explicit selection, and thread `accountId -> profileKey` through the existing Express publish endpoints into the current publisher. Keep draft persistence unchanged and attach account context only to the publish actions.

**Tech Stack:** TypeScript, React, Express, Zod, Vitest, Testing Library, Supertest.

---

## File Structure

- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`: add single-view account loading, selection state, gating, and request wiring.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`: send `accountId` with single publish requests.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`: parse and validate single publish account selection.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`: pass through optional `profileKey` into the publisher dependencies.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`: add request schema for single publish account selection.
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Modify `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`

### Task 1: Add failing tests for account-aware single publishing

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`

- [ ] **Step 1: Write the failing tests**

Add tests that cover:

```ts
expect(screen.getByLabelText("发布账号")).toBeInTheDocument();
expect(screen.getByRole("button", { name: "保存草稿" })).toBeDisabled();

await preparePublish("draft_1", "acc_1");
expect(fetchMock).toHaveBeenCalledWith(
  "http://127.0.0.1:4318/api/drafts/draft_1/prepare-publish",
  expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ accountId: "acc_1" })
  })
);
```

And server validation like:

```ts
await request(app)
  .post(`/api/drafts/${draftId}/publish`)
  .send({ accountId: pausedAccount.id })
  .expect(409);
```

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/client/App.test.tsx tests/client/api.test.ts tests/server/app.test.ts`
Expected: FAIL because the single flow does not load accounts or accept `accountId` yet.

### Task 2: Implement single-view account selection and endpoint validation

**Files:**
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`
- Modify: `/Users/bytedance/.config/superpowers/worktrees/bytedance/xhs-matrix-publishing-center/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`

- [ ] **Step 1: Add the request schema**

Define:

```ts
export const draftPublishAccountSchema = z.object({
  accountId: nonEmptyString
});
```

- [ ] **Step 2: Implement the minimal API/client wiring**

Update client helpers:

```ts
export async function preparePublish(draftId: string, accountId: string)
export async function publishDraft(draftId: string, accountId: string)
```

Both should `POST` JSON with `accountId`.

- [ ] **Step 3: Implement the minimal server validation**

In the draft publish routes:

```ts
const parsed = draftPublishAccountSchema.parse(req.body);
const account = deps.repo.getAccount(parsed.accountId);
```

Reject missing/inactive accounts, then call:

```ts
await deps.preparePublish(req.params.id, account.profileKey);
await deps.publishDraft(req.params.id, account.profileKey);
```

- [ ] **Step 4: Implement the single-view account picker**

Load accounts on the single page, add:

```tsx
<label htmlFor="single-account">发布账号</label>
<select id="single-account" ...>
```

Disable save/prepare/publish until a valid active account is selected.

- [ ] **Step 5: Re-run the focused tests**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test -- tests/client/App.test.tsx tests/client/api.test.ts tests/server/app.test.ts`
Expected: PASS.

### Task 3: Full verification and commit

**Files:**
- Verify the working tree after Tasks 1-2.

- [ ] **Step 1: Run the full test suite**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm test`
Expected: PASS.

- [ ] **Step 2: Run the production build**

Run: `PATH="/Users/bytedance/.nvm/versions/node/v20.20.2/bin:$PATH" npm run build`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/client/App.tsx src/client/api.ts src/server/http/app.ts src/server/index.ts src/shared/schemas.ts tests/client/App.test.tsx tests/client/api.test.ts tests/server/app.test.ts docs/superpowers/specs/2026-04-26-single-draft-account-selection-design.md docs/superpowers/plans/2026-04-26-single-draft-account-selection.md
git commit -m "feat: require account selection for single publish"
```
