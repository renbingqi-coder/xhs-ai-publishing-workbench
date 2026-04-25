# Local Image Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users choose local images from the browser UI, upload them into a local cache directory, and reuse the cached file paths in the existing draft and publish flow.

**Architecture:** Add a small image-upload API that stores selected files under `data/uploads`, then extend the client to call that API and merge the returned local paths into the existing `imagePaths` field. Keep the draft schema and Playwright publisher contract unchanged so the new picker layers cleanly onto the current flow.

**Tech Stack:** TypeScript, React, Express, Multer, Vitest, Testing Library, Supertest.

---

## File Structure

- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`: add upload directory configuration.
- Create `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/uploads/imageUploadStore.ts`: save image files into the local cache directory.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`: expose `POST /api/uploads/images`.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`: wire the upload store into the app.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`: add upload response schema.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`: add typed image upload client.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`: add file picker button, hidden input, uploaded-path merge logic, and selected-image list.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/styles.css`: style the new image-picker controls and list.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/.env.example`: document upload directory.
- Modify `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`: explain local image selection behavior.
- Test `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`
- Test `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Test `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`

### Task 1: Add failing tests for the upload API

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/server/app.test.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`

- [ ] **Step 1: Write the failing upload route test**

Add a test that posts an image fixture to `POST /api/uploads/images` and expects a JSON body with one cached path.

- [ ] **Step 2: Run the focused app test to verify it fails**

Run: `npm test -- tests/server/app.test.ts`
Expected: FAIL because the route does not exist yet.

### Task 2: Add failing tests for the client image-picker flow

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/api.test.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/tests/client/App.test.tsx`

- [ ] **Step 1: Write the failing client upload API test**

Add a test that calls `uploadImages(files)` and expects a `FormData` request to `/api/uploads/images`.

- [ ] **Step 2: Write the failing App test**

Add a test that selects two image files, receives cached local paths, and expects the image path textarea plus selected-image list to update.

- [ ] **Step 3: Run the focused client tests to verify they fail**

Run: `npm test -- tests/client/api.test.ts tests/client/App.test.tsx`
Expected: FAIL because the upload client and picker UI do not exist yet.

### Task 3: Implement minimal upload storage and server route

**Files:**
- Create: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/uploads/imageUploadStore.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/config.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/http/app.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/server/index.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/.env.example`

- [ ] **Step 1: Add the upload directory config**
- [ ] **Step 2: Implement local image caching**
- [ ] **Step 3: Add `POST /api/uploads/images`**
- [ ] **Step 4: Re-run the focused app test**

### Task 4: Implement the client upload API and picker UI

**Files:**
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/shared/schemas.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/api.ts`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/App.tsx`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/src/client/styles.css`
- Modify: `/Users/bytedance/Documents/Codex/2026-04-23-superpowers-plugin-superpowers-openai-curated/README.md`

- [ ] **Step 1: Add the upload response schema and client helper**
- [ ] **Step 2: Add hidden file input + 选择图片 button**
- [ ] **Step 3: Merge uploaded paths into the existing textarea state**
- [ ] **Step 4: Render a selected-image list**
- [ ] **Step 5: Re-run the focused client tests**

### Task 5: Full verification and browser check

**Files:**
- Verify only

- [ ] **Step 1: Run the full verification suite**

Run:

```bash
npm test
npm run build
```

- [ ] **Step 2: Reload the in-app browser**

Reload `http://127.0.0.1:5173`, verify the `选择图片` button appears, and confirm a local image selection updates the form state.
