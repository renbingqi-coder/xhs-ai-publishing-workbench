# Xiaohongshu AI Publishing Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local web workbench that generates Xiaohongshu-style note drafts with AI, saves editable drafts locally, and opens the web creator center with the draft filled in while stopping before publish.

**Architecture:** A Vite React client talks to a localhost Express API. The API owns AI generation, SQLite persistence, and a Playwright publisher service that uses a persistent browser profile and never clicks the final publish button. Shared Zod schemas define the contract between client, server, tests, and stored data.

**Tech Stack:** TypeScript, React, Vite, Express, Zod, better-sqlite3, OpenAI-compatible SDK, Playwright, Vitest, Testing Library, Supertest.

---

## File Structure

- Create `package.json`: scripts, dependencies, and dev tooling for the full local app.
- Create `tsconfig.json`: shared TypeScript settings for client, server, and tests.
- Create `vite.config.ts`: Vite React setup plus `/api` proxy to the Express server.
- Create `vitest.config.ts`: test environment and coverage roots.
- Create `.env.example`: documented local configuration.
- Create `.gitignore`: excludes dependencies, build outputs, local DB, browser profile, and secrets.
- Create `index.html`: Vite entry page.
- Create `src/shared/schemas.ts`: Zod schemas and exported TypeScript types.
- Create `src/server/config.ts`: environment parsing and runtime paths.
- Create `src/server/db/connection.ts`: SQLite connection and migrations.
- Create `src/server/drafts/draftRepository.ts`: draft and automation run persistence.
- Create `src/server/ai/prompt.ts`: template-aware AI prompt builder.
- Create `src/server/ai/generator.ts`: OpenAI-compatible generation and JSON validation.
- Create `src/server/automation/selectors.ts`: centralized creator center selectors.
- Create `src/server/automation/publisher.ts`: Playwright browser orchestration and fill logic.
- Create `src/server/http/app.ts`: Express app and API routes.
- Create `src/server/index.ts`: server entrypoint.
- Create `src/client/main.tsx`: React entrypoint.
- Create `src/client/App.tsx`: main workbench UI.
- Create `src/client/api.ts`: typed browser API client.
- Create `src/client/styles.css`: app styling.
- Create `tests/shared/schemas.test.ts`: schema validation tests.
- Create `tests/server/draftRepository.test.ts`: SQLite repository tests.
- Create `tests/server/generator.test.ts`: AI generator tests with fake model responses.
- Create `tests/server/app.test.ts`: API integration tests.
- Create `tests/server/publisher.test.ts`: Playwright fill tests against a mock creator page.
- Create `tests/client/App.test.tsx`: UI smoke tests.

## Task 1: Project Scaffold And Test Harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `.gitignore`
- Create: `index.html`
- Create: `src/client/main.tsx`
- Create: `src/client/App.tsx`
- Create: `src/client/styles.css`
- Test: `tests/client/App.test.tsx`

- [ ] **Step 1: Add package metadata and scripts**

Create `package.json`:

```json
{
  "name": "xiaohongshu-ai-publishing-workbench",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "concurrently -n server,web -c blue,green \"tsx watch src/server/index.ts\" \"vite --host 127.0.0.1\"",
    "dev:server": "tsx watch src/server/index.ts",
    "dev:web": "vite --host 127.0.0.1",
    "build": "tsc --noEmit && vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "playwright:install": "playwright install chromium"
  },
  "dependencies": {
    "@vitejs/plugin-react": "^5.0.0",
    "better-sqlite3": "^11.8.1",
    "cors": "^2.8.5",
    "dotenv": "^16.4.7",
    "express": "^4.21.2",
    "multer": "^1.4.5-lts.1",
    "nanoid": "^5.0.9",
    "openai": "^4.78.1",
    "playwright": "^1.49.1",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.1.0",
    "@types/better-sqlite3": "^7.6.12",
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/multer": "^1.4.12",
    "@types/node": "^22.10.5",
    "@types/react": "^19.0.2",
    "@types/react-dom": "^19.0.2",
    "@types/supertest": "^6.0.2",
    "concurrently": "^9.1.2",
    "jsdom": "^25.0.1",
    "supertest": "^7.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vite": "^6.0.7",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Add TypeScript and Vite config**

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["DOM", "DOM.Iterable", "ES2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "types": ["node", "vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "tests", "vite.config.ts", "vitest.config.ts"]
}
```

Create `vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4317"
    }
  }
});
```

Create `vitest.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["@testing-library/jest-dom/vitest"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts", "src/**/*.tsx"]
    }
  }
});
```

- [ ] **Step 3: Add local config examples and ignored paths**

Create `.env.example`:

```bash
PORT=4317
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
DATABASE_PATH=./data/workbench.sqlite
BROWSER_PROFILE_DIR=./data/browser-profile
XHS_CREATOR_URL=https://creator.xiaohongshu.com/publish/publish
```

Create `.gitignore`:

```gitignore
node_modules/
dist/
coverage/
.env
data/
playwright-report/
test-results/
.DS_Store
```

- [ ] **Step 4: Write the failing UI smoke test**

Create `tests/client/App.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import App from "../../src/client/App";

describe("App", () => {
  it("renders the local workbench surface", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "小红书 AI 发布工作台" })).toBeInTheDocument();
    expect(screen.getByLabelText("一句话主题")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "生成草稿" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Run the UI smoke test to verify it fails**

Run:

```bash
npm install
npm test -- tests/client/App.test.tsx
```

Expected: FAIL because `src/client/App.tsx` does not exist.

- [ ] **Step 6: Add the minimal React app**

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>小红书 AI 发布工作台</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client/main.tsx"></script>
  </body>
</html>
```

Create `src/client/main.tsx`:

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

Create `src/client/App.tsx`:

```tsx
export default function App() {
  return (
    <main className="app-shell">
      <section className="workspace">
        <h1>小红书 AI 发布工作台</h1>
        <form className="composer">
          <label htmlFor="topic">一句话主题</label>
          <textarea id="topic" name="topic" placeholder="例如：春天通勤包推荐" rows={4} />
          <button type="button">生成草稿</button>
        </form>
      </section>
    </main>
  );
}
```

Create `src/client/styles.css`:

```css
:root {
  color: #1b1d23;
  background: #f7f5f2;
  font-family:
    Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

body {
  margin: 0;
}

button,
textarea,
select,
input {
  font: inherit;
}

.app-shell {
  min-height: 100vh;
  padding: 32px;
}

.workspace {
  max-width: 1120px;
  margin: 0 auto;
}

.composer {
  display: grid;
  gap: 12px;
  max-width: 720px;
}
```

- [ ] **Step 7: Run tests and type check**

Run:

```bash
npm test -- tests/client/App.test.tsx
npm run build
```

Expected: PASS for the smoke test and successful TypeScript/Vite build.

- [ ] **Step 8: Commit scaffold**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts vitest.config.ts .env.example .gitignore index.html src/client tests/client
git commit -m "chore: scaffold Xiaohongshu workbench"
```

## Task 2: Shared Schemas And Draft Contract

**Files:**
- Create: `src/shared/schemas.ts`
- Test: `tests/shared/schemas.test.ts`

- [ ] **Step 1: Write failing schema tests**

Create `tests/shared/schemas.test.ts`:

```ts
import {
  draftStatusSchema,
  generatedNoteSchema,
  templateSchema,
  upsertDraftSchema
} from "../../src/shared/schemas";

describe("shared schemas", () => {
  it("accepts a complete AI generated note", () => {
    const parsed = generatedNoteSchema.parse({
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面放通勤场景", "封面展示容量"],
      factChecks: ["确认价格和库存"],
      template: "shopping"
    });

    expect(parsed.titleOptions).toHaveLength(5);
    expect(parsed.template).toBe("shopping");
  });

  it("rejects fewer than five title options", () => {
    expect(() =>
      generatedNoteSchema.parse({
        titleOptions: ["标题1"],
        body: "正文内容",
        hashtags: ["通勤"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认事实"],
        template: "auto"
      })
    ).toThrow();
  });

  it("normalizes hashtags and validates draft input", () => {
    const parsed = upsertDraftSchema.parse({
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "通勤包这样选",
      titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
      body: "正文",
      hashtags: ["#通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认容量描述"],
      imagePaths: []
    });

    expect(parsed.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("exposes stable enum values", () => {
    expect(templateSchema.options).toEqual(["auto", "shopping", "local", "knowledge", "personal"]);
    expect(draftStatusSchema.options).toEqual(["draft", "ready", "filled", "failed"]);
  });
});
```

- [ ] **Step 2: Run schema tests to verify failure**

Run:

```bash
npm test -- tests/shared/schemas.test.ts
```

Expected: FAIL because `src/shared/schemas.ts` does not exist.

- [ ] **Step 3: Implement shared schemas**

Create `src/shared/schemas.ts`:

```ts
import { z } from "zod";

export const templateSchema = z.enum(["auto", "shopping", "local", "knowledge", "personal"]);
export type NoteTemplate = z.infer<typeof templateSchema>;

export const draftStatusSchema = z.enum(["draft", "ready", "filled", "failed"]);
export type DraftStatus = z.infer<typeof draftStatusSchema>;

export const automationRunStatusSchema = z.enum([
  "started",
  "waiting_login",
  "filled",
  "failed",
  "cancelled"
]);
export type AutomationRunStatus = z.infer<typeof automationRunStatusSchema>;

const nonEmptyString = z.string().trim().min(1);

export const hashtagSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.replace(/^#+/, "").trim())
  .pipe(z.string().min(1));

export const generatedNoteSchema = z.object({
  titleOptions: z.array(nonEmptyString).length(5),
  body: nonEmptyString,
  hashtags: z.array(hashtagSchema).min(1).max(20),
  coverIdeas: z.array(nonEmptyString).min(1).max(5),
  factChecks: z.array(nonEmptyString).min(1).max(12),
  template: templateSchema
});
export type GeneratedNote = z.infer<typeof generatedNoteSchema>;

export const upsertDraftSchema = z.object({
  topic: nonEmptyString,
  template: templateSchema,
  selectedTitle: nonEmptyString,
  titleOptions: z.array(nonEmptyString).length(5),
  body: nonEmptyString,
  hashtags: z.array(hashtagSchema).min(1).max(20),
  coverIdeas: z.array(nonEmptyString).min(1).max(5),
  factChecks: z.array(nonEmptyString).min(1).max(12),
  imagePaths: z.array(z.string().trim().min(1)).default([])
});
export type UpsertDraftInput = z.infer<typeof upsertDraftSchema>;

export const draftSchema = upsertDraftSchema.extend({
  id: nonEmptyString,
  status: draftStatusSchema,
  createdAt: nonEmptyString,
  updatedAt: nonEmptyString
});
export type Draft = z.infer<typeof draftSchema>;

export const automationRunSchema = z.object({
  id: nonEmptyString,
  draftId: nonEmptyString,
  status: automationRunStatusSchema,
  message: z.string(),
  createdAt: nonEmptyString
});
export type AutomationRun = z.infer<typeof automationRunSchema>;
```

- [ ] **Step 4: Run schema tests**

Run:

```bash
npm test -- tests/shared/schemas.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit schemas**

```bash
git add src/shared tests/shared
git commit -m "feat: add shared draft schemas"
```

## Task 3: SQLite Persistence

**Files:**
- Create: `src/server/config.ts`
- Create: `src/server/db/connection.ts`
- Create: `src/server/drafts/draftRepository.ts`
- Test: `tests/server/draftRepository.test.ts`

- [ ] **Step 1: Write failing repository tests**

Create `tests/server/draftRepository.test.ts`:

```ts
import Database from "better-sqlite3";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";
import { migrate } from "../../src/server/db/connection";

function createMemoryRepository() {
  const db = new Database(":memory:");
  migrate(db);
  return createDraftRepository(db);
}

const draftInput = {
  topic: "春天通勤包推荐",
  template: "auto" as const,
  selectedTitle: "通勤包这样选",
  titleOptions: ["通勤包这样选", "标题2", "标题3", "标题4", "标题5"],
  body: "正文",
  hashtags: ["通勤", "包包推荐"],
  coverIdeas: ["封面建议"],
  factChecks: ["确认容量描述"],
  imagePaths: []
};

describe("draftRepository", () => {
  it("creates and reads a draft", () => {
    const repo = createMemoryRepository();

    const created = repo.createDraft(draftInput);
    const found = repo.getDraft(created.id);

    expect(found).toMatchObject({
      id: created.id,
      topic: draftInput.topic,
      selectedTitle: draftInput.selectedTitle,
      status: "draft"
    });
    expect(found?.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("updates a draft and marks status", () => {
    const repo = createMemoryRepository();
    const created = repo.createDraft(draftInput);

    const updated = repo.updateDraft(created.id, {
      ...draftInput,
      selectedTitle: "新的标题",
      imagePaths: ["/tmp/image.png"]
    });
    const marked = repo.setDraftStatus(created.id, "ready");

    expect(updated?.selectedTitle).toBe("新的标题");
    expect(marked?.status).toBe("ready");
    expect(marked?.imagePaths).toEqual(["/tmp/image.png"]);
  });

  it("creates automation run records", () => {
    const repo = createMemoryRepository();
    const draft = repo.createDraft(draftInput);

    const run = repo.createAutomationRun(draft.id, "started", "Opening creator center");
    const found = repo.getAutomationRun(run.id);

    expect(found).toMatchObject({
      id: run.id,
      draftId: draft.id,
      status: "started",
      message: "Opening creator center"
    });
  });
});
```

- [ ] **Step 2: Run repository tests to verify failure**

Run:

```bash
npm test -- tests/server/draftRepository.test.ts
```

Expected: FAIL because repository files do not exist.

- [ ] **Step 3: Add config and migrations**

Create `src/server/config.ts`:

```ts
import "dotenv/config";
import path from "node:path";

export type AppConfig = {
  port: number;
  databasePath: string;
  browserProfileDir: string;
  creatorUrl: string;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
};

export function getConfig(env = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 4317),
    databasePath: path.resolve(env.DATABASE_PATH ?? "./data/workbench.sqlite"),
    browserProfileDir: path.resolve(env.BROWSER_PROFILE_DIR ?? "./data/browser-profile"),
    creatorUrl: env.XHS_CREATOR_URL ?? "https://creator.xiaohongshu.com/publish/publish",
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    openaiBaseUrl: env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    openaiModel: env.OPENAI_MODEL ?? "gpt-4.1-mini"
  };
}
```

Create `src/server/db/connection.ts`:

```ts
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type SqliteDatabase = Database.Database;

export function openDatabase(databasePath: string): SqliteDatabase {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  migrate(db);
  return db;
}

export function migrate(db: SqliteDatabase) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      template TEXT NOT NULL,
      selected_title TEXT NOT NULL,
      title_options_json TEXT NOT NULL,
      body TEXT NOT NULL,
      hashtags_json TEXT NOT NULL,
      cover_ideas_json TEXT NOT NULL,
      fact_checks_json TEXT NOT NULL,
      image_paths_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      draft_id TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (draft_id) REFERENCES drafts(id)
    );
  `);
}
```

- [ ] **Step 4: Implement repository**

Create `src/server/drafts/draftRepository.ts`:

```ts
import { nanoid } from "nanoid";
import {
  type AutomationRun,
  type AutomationRunStatus,
  automationRunSchema,
  type Draft,
  type DraftStatus,
  draftSchema,
  type UpsertDraftInput,
  upsertDraftSchema
} from "../../shared/schemas";
import type { SqliteDatabase } from "../db/connection";

type DraftRow = {
  id: string;
  topic: string;
  template: string;
  selected_title: string;
  title_options_json: string;
  body: string;
  hashtags_json: string;
  cover_ideas_json: string;
  fact_checks_json: string;
  image_paths_json: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type AutomationRunRow = {
  id: string;
  draft_id: string;
  status: string;
  message: string;
  created_at: string;
};

function nowIso() {
  return new Date().toISOString();
}

function parseJsonArray(value: string) {
  const parsed = JSON.parse(value) as unknown;
  return Array.isArray(parsed) ? parsed : [];
}

function rowToDraft(row: DraftRow): Draft {
  return draftSchema.parse({
    id: row.id,
    topic: row.topic,
    template: row.template,
    selectedTitle: row.selected_title,
    titleOptions: parseJsonArray(row.title_options_json),
    body: row.body,
    hashtags: parseJsonArray(row.hashtags_json),
    coverIdeas: parseJsonArray(row.cover_ideas_json),
    factChecks: parseJsonArray(row.fact_checks_json),
    imagePaths: parseJsonArray(row.image_paths_json),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

function rowToAutomationRun(row: AutomationRunRow): AutomationRun {
  return automationRunSchema.parse({
    id: row.id,
    draftId: row.draft_id,
    status: row.status,
    message: row.message,
    createdAt: row.created_at
  });
}

export function createDraftRepository(db: SqliteDatabase) {
  return {
    listDrafts(): Draft[] {
      const rows = db.prepare("SELECT * FROM drafts ORDER BY updated_at DESC").all() as DraftRow[];
      return rows.map(rowToDraft);
    },

    getDraft(id: string): Draft | null {
      const row = db.prepare("SELECT * FROM drafts WHERE id = ?").get(id) as DraftRow | undefined;
      return row ? rowToDraft(row) : null;
    },

    createDraft(input: UpsertDraftInput): Draft {
      const parsed = upsertDraftSchema.parse(input);
      const id = nanoid();
      const createdAt = nowIso();
      db.prepare(`
        INSERT INTO drafts (
          id, topic, template, selected_title, title_options_json, body, hashtags_json,
          cover_ideas_json, fact_checks_json, image_paths_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        parsed.topic,
        parsed.template,
        parsed.selectedTitle,
        JSON.stringify(parsed.titleOptions),
        parsed.body,
        JSON.stringify(parsed.hashtags),
        JSON.stringify(parsed.coverIdeas),
        JSON.stringify(parsed.factChecks),
        JSON.stringify(parsed.imagePaths),
        "draft",
        createdAt,
        createdAt
      );
      return this.getDraft(id) as Draft;
    },

    updateDraft(id: string, input: UpsertDraftInput): Draft | null {
      const parsed = upsertDraftSchema.parse(input);
      const updatedAt = nowIso();
      const result = db.prepare(`
        UPDATE drafts
        SET topic = ?, template = ?, selected_title = ?, title_options_json = ?, body = ?,
            hashtags_json = ?, cover_ideas_json = ?, fact_checks_json = ?,
            image_paths_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        parsed.topic,
        parsed.template,
        parsed.selectedTitle,
        JSON.stringify(parsed.titleOptions),
        parsed.body,
        JSON.stringify(parsed.hashtags),
        JSON.stringify(parsed.coverIdeas),
        JSON.stringify(parsed.factChecks),
        JSON.stringify(parsed.imagePaths),
        updatedAt,
        id
      );
      return result.changes === 0 ? null : this.getDraft(id);
    },

    setDraftStatus(id: string, status: DraftStatus): Draft | null {
      const updatedAt = nowIso();
      const result = db
        .prepare("UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?")
        .run(status, updatedAt, id);
      return result.changes === 0 ? null : this.getDraft(id);
    },

    createAutomationRun(
      draftId: string,
      status: AutomationRunStatus,
      message: string
    ): AutomationRun {
      const id = nanoid();
      const createdAt = nowIso();
      db.prepare(`
        INSERT INTO automation_runs (id, draft_id, status, message, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, draftId, status, message, createdAt);
      return this.getAutomationRun(id) as AutomationRun;
    },

    getAutomationRun(id: string): AutomationRun | null {
      const row = db
        .prepare("SELECT * FROM automation_runs WHERE id = ?")
        .get(id) as AutomationRunRow | undefined;
      return row ? rowToAutomationRun(row) : null;
    }
  };
}
```

- [ ] **Step 5: Run repository tests**

Run:

```bash
npm test -- tests/server/draftRepository.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit persistence**

```bash
git add src/server/config.ts src/server/db src/server/drafts tests/server/draftRepository.test.ts
git commit -m "feat: persist local drafts in SQLite"
```

## Task 4: AI Generation Service

**Files:**
- Create: `src/server/ai/prompt.ts`
- Create: `src/server/ai/generator.ts`
- Test: `tests/server/generator.test.ts`

- [ ] **Step 1: Write failing AI generator tests**

Create `tests/server/generator.test.ts`:

```ts
import { buildPrompt, generateNote } from "../../src/server/ai/generator";

describe("AI generator", () => {
  it("builds a template-aware prompt", () => {
    const prompt = buildPrompt({ topic: "春天通勤包推荐", template: "shopping" });

    expect(prompt).toContain("春天通勤包推荐");
    expect(prompt).toContain("带货/商品种草");
    expect(prompt).toContain("factChecks");
    expect(prompt).toContain("JSON");
  });

  it("parses valid model JSON", async () => {
    const note = await generateNote(
      { topic: "春天通勤包推荐", template: "auto" },
      {
        createCompletion: async () =>
          JSON.stringify({
            titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
            body: "正文内容",
            hashtags: ["通勤", "包包推荐"],
            coverIdeas: ["封面放通勤场景"],
            factChecks: ["确认价格"],
            template: "auto"
          })
      }
    );

    expect(note.titleOptions).toHaveLength(5);
    expect(note.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("throws a readable error for invalid JSON", async () => {
    await expect(
      generateNote(
        { topic: "春天通勤包推荐", template: "auto" },
        { createCompletion: async () => "not json" }
      )
    ).rejects.toThrow("AI response was not valid JSON");
  });
});
```

- [ ] **Step 2: Run generator tests to verify failure**

Run:

```bash
npm test -- tests/server/generator.test.ts
```

Expected: FAIL because generator files do not exist.

- [ ] **Step 3: Implement prompt builder**

Create `src/server/ai/prompt.ts`:

```ts
import type { NoteTemplate } from "../../shared/schemas";

const templateLabels: Record<NoteTemplate, string> = {
  auto: "自动判断",
  shopping: "带货/商品种草",
  local: "本地生活/探店服务",
  knowledge: "知识干货/经验教程",
  personal: "个人 IP/观点故事"
};

export type PromptInput = {
  topic: string;
  template: NoteTemplate;
};

export function buildPrompt(input: PromptInput) {
  const label = templateLabels[input.template];
  return `
你是一个小红书内容策划助手。请根据用户的一句话主题生成一篇可编辑的笔记草稿。

主题：${input.topic}
模板：${label}

要求：
- 标题像真实小红书笔记，不要像硬广。
- 正文要自然、有场景、有信息密度。
- 如果模板是带货/商品种草，强调使用场景、适用人群、体验描述，不编造价格和功效。
- 如果模板是本地生活/探店服务，强调位置、服务体验、适合人群，不编造门店资质。
- 如果模板是知识干货，强调步骤、清单、避坑点。
- 如果模板是个人 IP，强调观点、故事和可信表达。
- 标记所有需要用户确认的事实、价格、功效、资质、活动和承诺。
- 避免绝对化医疗、功效、收益承诺。
- 不要诱导虚假体验、虚构资质或冒充官方身份。

只返回 JSON，不要返回 Markdown。JSON 结构必须是：
{
  "titleOptions": ["5 个标题候选"],
  "body": "正文",
  "hashtags": ["标签，不带 #"],
  "coverIdeas": ["2-3 个封面建议"],
  "factChecks": ["需要用户确认的事实或风险表达"],
  "template": "${input.template}"
}
`.trim();
}
```

- [ ] **Step 4: Implement generator with injectable model client**

Create `src/server/ai/generator.ts`:

```ts
import OpenAI from "openai";
import {
  generatedNoteSchema,
  type GeneratedNote,
  type NoteTemplate,
  templateSchema
} from "../../shared/schemas";
import type { AppConfig } from "../config";
import { buildPrompt } from "./prompt";

export { buildPrompt };

export type GenerateNoteInput = {
  topic: string;
  template: NoteTemplate;
};

export type CompletionClient = {
  createCompletion(prompt: string): Promise<string>;
};

export function createOpenAICompletionClient(config: AppConfig): CompletionClient {
  const client = new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl
  });

  return {
    async createCompletion(prompt: string) {
      if (!config.openaiApiKey) {
        throw new Error("OPENAI_API_KEY is missing");
      }

      const response = await client.chat.completions.create({
        model: config.openaiModel,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.8
      });

      return response.choices[0]?.message?.content ?? "";
    }
  };
}

function parseModelJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("AI response was not valid JSON");
  }
}

export async function generateNote(
  input: GenerateNoteInput,
  client: CompletionClient
): Promise<GeneratedNote> {
  const template = templateSchema.parse(input.template);
  const prompt = buildPrompt({ topic: input.topic, template });
  const raw = await client.createCompletion(prompt);
  const parsed = parseModelJson(raw);
  return generatedNoteSchema.parse(parsed);
}
```

- [ ] **Step 5: Run generator tests**

Run:

```bash
npm test -- tests/server/generator.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit AI generation**

```bash
git add src/server/ai tests/server/generator.test.ts
git commit -m "feat: generate Xiaohongshu drafts with AI"
```

## Task 5: Express API

**Files:**
- Create: `src/server/http/app.ts`
- Create: `src/server/index.ts`
- Test: `tests/server/app.test.ts`

- [ ] **Step 1: Write failing API tests**

Create `tests/server/app.test.ts`:

```ts
import Database from "better-sqlite3";
import request from "supertest";
import { createApp } from "../../src/server/http/app";
import { migrate } from "../../src/server/db/connection";
import { createDraftRepository } from "../../src/server/drafts/draftRepository";

function makeApp() {
  const db = new Database(":memory:");
  migrate(db);
  const repo = createDraftRepository(db);
  const app = createApp({
    repo,
    generator: async () => ({
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤", "包包推荐"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      template: "auto"
    }),
    preparePublish: async (draftId: string) =>
      repo.createAutomationRun(draftId, "started", "Opening creator center")
  });
  return { app, repo };
}

describe("API", () => {
  it("generates a draft payload", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/generate")
      .send({ topic: "春天通勤包推荐", template: "auto" })
      .expect(200);

    expect(response.body.titleOptions).toHaveLength(5);
    expect(response.body.hashtags).toEqual(["通勤", "包包推荐"]);
  });

  it("creates and lists drafts", async () => {
    const { app } = makeApp();
    const payload = {
      topic: "春天通勤包推荐",
      template: "auto",
      selectedTitle: "标题1",
      titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
      body: "正文内容",
      hashtags: ["通勤"],
      coverIdeas: ["封面建议"],
      factChecks: ["确认价格"],
      imagePaths: []
    };

    const created = await request(app).post("/api/drafts").send(payload).expect(201);
    const listed = await request(app).get("/api/drafts").expect(200);

    expect(created.body.id).toBeTruthy();
    expect(listed.body).toHaveLength(1);
  });

  it("starts prepare publish for an existing draft", async () => {
    const { app } = makeApp();
    const created = await request(app)
      .post("/api/drafts")
      .send({
        topic: "春天通勤包推荐",
        template: "auto",
        selectedTitle: "标题1",
        titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
        body: "正文内容",
        hashtags: ["通勤"],
        coverIdeas: ["封面建议"],
        factChecks: ["确认价格"],
        imagePaths: []
      })
      .expect(201);

    const run = await request(app)
      .post(`/api/drafts/${created.body.id}/prepare-publish`)
      .expect(202);

    expect(run.body.status).toBe("started");
  });
});
```

- [ ] **Step 2: Run API tests to verify failure**

Run:

```bash
npm test -- tests/server/app.test.ts
```

Expected: FAIL because `src/server/http/app.ts` does not exist.

- [ ] **Step 3: Implement Express app**

Create `src/server/http/app.ts`:

```ts
import cors from "cors";
import express from "express";
import { z } from "zod";
import { templateSchema, upsertDraftSchema, type GeneratedNote } from "../../shared/schemas";
import type { createDraftRepository } from "../drafts/draftRepository";

type DraftRepository = ReturnType<typeof createDraftRepository>;

export type AppDependencies = {
  repo: DraftRepository;
  generator: (input: { topic: string; template: z.infer<typeof templateSchema> }) => Promise<GeneratedNote>;
  preparePublish: (draftId: string) => Promise<unknown>;
};

const generateRequestSchema = z.object({
  topic: z.string().trim().min(1),
  template: templateSchema.default("auto")
});

export function createApp(deps: AppDependencies) {
  const app = express();
  app.use(cors({ origin: ["http://127.0.0.1:5173", "http://localhost:5173"] }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/generate", async (req, res, next) => {
    try {
      const input = generateRequestSchema.parse(req.body);
      const note = await deps.generator(input);
      res.json(note);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/drafts", (_req, res) => {
    res.json(deps.repo.listDrafts());
  });

  app.get("/api/drafts/:id", (req, res) => {
    const draft = deps.repo.getDraft(req.params.id);
    if (!draft) {
      res.status(404).json({ error: "Draft not found" });
      return;
    }
    res.json(draft);
  });

  app.post("/api/drafts", (req, res, next) => {
    try {
      const draft = deps.repo.createDraft(upsertDraftSchema.parse(req.body));
      res.status(201).json(draft);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/drafts/:id", (req, res, next) => {
    try {
      const draft = deps.repo.updateDraft(req.params.id, upsertDraftSchema.parse(req.body));
      if (!draft) {
        res.status(404).json({ error: "Draft not found" });
        return;
      }
      res.json(draft);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/drafts/:id/prepare-publish", async (req, res, next) => {
    try {
      if (!deps.repo.getDraft(req.params.id)) {
        res.status(404).json({ error: "Draft not found" });
        return;
      }
      const run = await deps.preparePublish(req.params.id);
      res.status(202).json(run);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/automation-runs/:id", (req, res) => {
    const run = deps.repo.getAutomationRun(req.params.id);
    if (!run) {
      res.status(404).json({ error: "Automation run not found" });
      return;
    }
    res.json(run);
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: error.flatten() });
      return;
    }
    const message = error instanceof Error ? error.message : "Unexpected error";
    res.status(500).json({ error: message });
  });

  return app;
}
```

- [ ] **Step 4: Implement server entrypoint**

Create `src/server/index.ts`:

```ts
import { getConfig } from "./config";
import { createOpenAICompletionClient, generateNote } from "./ai/generator";
import { createDraftRepository } from "./drafts/draftRepository";
import { openDatabase } from "./db/connection";
import { createApp } from "./http/app";

const config = getConfig();
const db = openDatabase(config.databasePath);
const repo = createDraftRepository(db);
const completionClient = createOpenAICompletionClient(config);

const app = createApp({
  repo,
  generator: (input) => generateNote(input, completionClient),
  preparePublish: async (draftId) =>
    repo.createAutomationRun(draftId, "failed", "Publisher service is connected in Task 6")
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Workbench API listening on http://127.0.0.1:${config.port}`);
});
```

- [ ] **Step 5: Run API tests and build**

Run:

```bash
npm test -- tests/server/app.test.ts
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit API**

```bash
git add src/server/http src/server/index.ts tests/server/app.test.ts
git commit -m "feat: expose workbench API"
```

## Task 6: Playwright Publisher Against Mock Creator Page

**Files:**
- Create: `src/server/automation/selectors.ts`
- Create: `src/server/automation/publisher.ts`
- Modify: `src/server/index.ts`
- Test: `tests/server/publisher.test.ts`

- [ ] **Step 1: Write failing publisher test**

Create `tests/server/publisher.test.ts`:

```ts
import { chromium } from "playwright";
import { fillCreatorPage } from "../../src/server/automation/publisher";

describe("publisher", () => {
  it("fills a mock creator page and does not click publish", async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.setContent(`
      <html>
        <body>
          <input aria-label="标题" />
          <textarea aria-label="正文"></textarea>
          <input aria-label="标签" />
          <input aria-label="图片上传" type="file" multiple />
          <button data-testid="publish">发布</button>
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

    await expect(page.locator("[aria-label='标题']").inputValue()).resolves.toBe("通勤包这样选");
    await expect(page.locator("[aria-label='正文']").inputValue()).resolves.toBe("正文内容");
    await expect(page.locator("[aria-label='标签']").inputValue()).resolves.toBe("#通勤 #包包推荐");
    await expect(page.locator("[data-testid='publish']").isVisible()).resolves.toBe(true);

    await browser.close();
  });
});
```

- [ ] **Step 2: Run publisher test to verify failure**

Run:

```bash
npm run playwright:install
npm test -- tests/server/publisher.test.ts
```

Expected: FAIL because publisher files do not exist.

- [ ] **Step 3: Add centralized selectors**

Create `src/server/automation/selectors.ts`:

```ts
export const creatorSelectors = {
  title: [
    "input[aria-label='标题']",
    "textarea[aria-label='标题']",
    "input[placeholder*='标题']",
    "textarea[placeholder*='标题']"
  ],
  body: [
    "textarea[aria-label='正文']",
    "[contenteditable='true'][aria-label*='正文']",
    "textarea[placeholder*='正文']",
    "[contenteditable='true']"
  ],
  tags: ["input[aria-label='标签']", "input[placeholder*='标签']"],
  fileInput: ["input[type='file'][aria-label='图片上传']", "input[type='file']"]
};
```

- [ ] **Step 4: Implement page fill logic**

Create `src/server/automation/publisher.ts`:

```ts
import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import type { Draft } from "../../shared/schemas";
import type { AppConfig } from "../config";
import type { createDraftRepository } from "../drafts/draftRepository";
import { creatorSelectors } from "./selectors";

type DraftRepository = ReturnType<typeof createDraftRepository>;

async function firstVisible(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) > 0) {
      return locator;
    }
  }
  throw new Error(`Creator control not found: ${selectors.join(", ")}`);
}

async function waitForAnySelector(page: Page, selectors: string[], timeout = 300_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    for (const selector of selectors) {
      const locator = page.locator(selector).first();
      if ((await locator.count()) > 0 && (await locator.isVisible())) {
        return;
      }
    }
    await page.waitForTimeout(1_000);
  }

  throw new Error(`Creator page is not ready. Checked selectors: ${selectors.join(", ")}`);
}

function formatTags(tags: string[]) {
  return tags.map((tag) => `#${tag.replace(/^#+/, "").trim()}`).join(" ");
}

export async function fillCreatorPage(page: Page, draft: Draft) {
  const title = await firstVisible(page, creatorSelectors.title);
  await title.fill(draft.selectedTitle);

  const body = await firstVisible(page, creatorSelectors.body);
  await body.fill(draft.body);

  const tags = await firstVisible(page, creatorSelectors.tags);
  await tags.fill(formatTags(draft.hashtags));

  if (draft.imagePaths.length > 0) {
    const missing = draft.imagePaths.filter((imagePath) => !fs.existsSync(imagePath));
    if (missing.length > 0) {
      throw new Error(`Image file not found: ${missing.join(", ")}`);
    }
    const fileInput = await firstVisible(page, creatorSelectors.fileInput);
    await fileInput.setInputFiles(draft.imagePaths);
  }
}

export async function launchPublisherContext(config: AppConfig): Promise<BrowserContext> {
  fs.mkdirSync(path.resolve(config.browserProfileDir), { recursive: true });
  return chromium.launchPersistentContext(config.browserProfileDir, {
    headless: false,
    viewport: { width: 1440, height: 960 }
  });
}

export async function preparePublish(
  draftId: string,
  repo: DraftRepository,
  config: AppConfig
) {
  const draft = repo.getDraft(draftId);
  if (!draft) {
    throw new Error("Draft not found");
  }

  const run = repo.createAutomationRun(draft.id, "started", "Opening creator center");
  const context = await launchPublisherContext(config);
  const page = context.pages()[0] ?? (await context.newPage());

  try {
    await page.goto(config.creatorUrl, { waitUntil: "domcontentloaded" });
    repo.createAutomationRun(draft.id, "waiting_login", "If login is required, complete it in the browser");
    await waitForAnySelector(page, [...creatorSelectors.title, ...creatorSelectors.body]);
    await fillCreatorPage(page, draft);
    repo.setDraftStatus(draft.id, "filled");
    return repo.createAutomationRun(draft.id, "filled", "Draft filled. Review the page before publishing.");
  } catch (error) {
    repo.setDraftStatus(draft.id, "failed");
    const message = error instanceof Error ? error.message : "Publisher failed";
    repo.createAutomationRun(draft.id, "failed", message);
    throw error;
  }
}
```

- [ ] **Step 5: Wire publisher into server entrypoint**

Modify `src/server/index.ts`:

```ts
import { getConfig } from "./config";
import { createOpenAICompletionClient, generateNote } from "./ai/generator";
import { preparePublish } from "./automation/publisher";
import { createDraftRepository } from "./drafts/draftRepository";
import { openDatabase } from "./db/connection";
import { createApp } from "./http/app";

const config = getConfig();
const db = openDatabase(config.databasePath);
const repo = createDraftRepository(db);
const completionClient = createOpenAICompletionClient(config);

const app = createApp({
  repo,
  generator: (input) => generateNote(input, completionClient),
  preparePublish: (draftId) => preparePublish(draftId, repo, config)
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Workbench API listening on http://127.0.0.1:${config.port}`);
});
```

- [ ] **Step 6: Run publisher and API tests**

Run:

```bash
npm test -- tests/server/publisher.test.ts tests/server/app.test.ts
npm run build
```

Expected: PASS.

- [ ] **Step 7: Commit publisher**

```bash
git add src/server/automation src/server/index.ts tests/server/publisher.test.ts
git commit -m "feat: fill creator center drafts with Playwright"
```

## Task 7: Full Workbench UI And API Client

**Files:**
- Create: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Modify: `src/client/styles.css`
- Test: `tests/client/App.test.tsx`

- [ ] **Step 1: Replace UI test with interactive workbench behavior**

Modify `tests/client/App.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../../src/client/App";

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/generate") {
          return new Response(
            JSON.stringify({
              titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
              body: "正文内容",
              hashtags: ["通勤", "包包推荐"],
              coverIdeas: ["封面建议"],
              factChecks: ["确认价格"],
              template: "auto"
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "/api/drafts" && init?.method === "POST") {
          return new Response(
            JSON.stringify({
              id: "draft_1",
              topic: "春天通勤包推荐",
              template: "auto",
              selectedTitle: "标题1",
              titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
              body: "正文内容",
              hashtags: ["通勤", "包包推荐"],
              coverIdeas: ["封面建议"],
              factChecks: ["确认价格"],
              imagePaths: [],
              status: "draft",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }),
            { status: 201, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "/api/drafts") {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        }
        return new Response(JSON.stringify({ error: "Unexpected request" }), { status: 500 });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates and saves a draft", async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("正文内容")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));

    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });
  });
});
```

- [ ] **Step 2: Run UI test to verify failure**

Run:

```bash
npm test -- tests/client/App.test.tsx
```

Expected: FAIL because UI does not call API or render generated results.

- [ ] **Step 3: Add typed API client**

Create `src/client/api.ts`:

```ts
import {
  draftSchema,
  generatedNoteSchema,
  type Draft,
  type GeneratedNote,
  type NoteTemplate,
  type UpsertDraftInput
} from "../shared/schemas";

async function parseJson<T>(response: Response, parser: { parse(value: unknown): T }) {
  const data = (await response.json()) as unknown;
  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : "Request failed";
    throw new Error(message);
  }
  return parser.parse(data);
}

export async function generateDraft(topic: string, template: NoteTemplate): Promise<GeneratedNote> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, template })
  });
  return parseJson(response, generatedNoteSchema);
}

export async function saveDraft(input: UpsertDraftInput): Promise<Draft> {
  const response = await fetch("/api/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  return parseJson(response, draftSchema);
}
```

- [ ] **Step 4: Implement workbench UI**

Modify `src/client/App.tsx`:

```tsx
import { useState } from "react";
import type { GeneratedNote, NoteTemplate } from "../shared/schemas";
import { generateDraft, saveDraft } from "./api";

const templates: Array<{ value: NoteTemplate; label: string }> = [
  { value: "auto", label: "自动" },
  { value: "shopping", label: "带货/商品种草" },
  { value: "local", label: "本地生活/探店" },
  { value: "knowledge", label: "知识干货" },
  { value: "personal", label: "个人 IP" }
];

export default function App() {
  const [topic, setTopic] = useState("");
  const [template, setTemplate] = useState<NoteTemplate>("auto");
  const [generated, setGenerated] = useState<GeneratedNote | null>(null);
  const [selectedTitle, setSelectedTitle] = useState("");
  const [body, setBody] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [imagePaths, setImagePaths] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    setMessage("");
    try {
      const note = await generateDraft(topic, template);
      setGenerated(note);
      setSelectedTitle(note.titleOptions[0]);
      setBody(note.body);
      setHashtags(note.hashtags.join(" "));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "生成失败");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!generated) {
      setMessage("请先生成草稿");
      return;
    }
    await saveDraft({
      topic,
      template: generated.template,
      selectedTitle,
      titleOptions: generated.titleOptions,
      body,
      hashtags: hashtags.split(/\s+/).filter(Boolean),
      coverIdeas: generated.coverIdeas,
      factChecks: generated.factChecks,
      imagePaths: imagePaths
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean)
    });
    setMessage("草稿已保存");
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <h1>小红书 AI 发布工作台</h1>
            <p>输入一句话主题，生成可编辑草稿，再准备填入创作中心。</p>
          </div>
        </header>

        <div className="layout">
          <section className="panel">
            <label htmlFor="topic">一句话主题</label>
            <textarea
              id="topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="例如：春天通勤包推荐"
              rows={4}
            />

            <label htmlFor="template">模板类型</label>
            <select
              id="template"
              value={template}
              onChange={(event) => setTemplate(event.target.value as NoteTemplate)}
            >
              {templates.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <button type="button" onClick={handleGenerate} disabled={loading || !topic.trim()}>
              {loading ? "生成中" : "生成草稿"}
            </button>
          </section>

          <section className="panel editor">
            <h2>草稿编辑</h2>
            {generated ? (
              <>
                <div className="title-options">
                  {generated.titleOptions.map((title) => (
                    <button
                      type="button"
                      key={title}
                      className={title === selectedTitle ? "selected" : ""}
                      onClick={() => setSelectedTitle(title)}
                    >
                      {title}
                    </button>
                  ))}
                </div>

                <label htmlFor="selected-title">标题</label>
                <input
                  id="selected-title"
                  value={selectedTitle}
                  onChange={(event) => setSelectedTitle(event.target.value)}
                />

                <label htmlFor="body">正文</label>
                <textarea id="body" value={body} onChange={(event) => setBody(event.target.value)} rows={12} />

                <label htmlFor="hashtags">标签</label>
                <input
                  id="hashtags"
                  value={hashtags}
                  onChange={(event) => setHashtags(event.target.value)}
                />

                <label htmlFor="image-paths">图片路径，一行一个</label>
                <textarea
                  id="image-paths"
                  value={imagePaths}
                  onChange={(event) => setImagePaths(event.target.value)}
                  rows={4}
                />

                <div className="insights">
                  <h3>封面建议</h3>
                  <ul>{generated.coverIdeas.map((idea) => <li key={idea}>{idea}</li>)}</ul>
                  <h3>需要确认</h3>
                  <ul>{generated.factChecks.map((fact) => <li key={fact}>{fact}</li>)}</ul>
                </div>

                <button type="button" onClick={handleSave}>
                  保存草稿
                </button>
              </>
            ) : (
              <p className="empty">生成后会在这里编辑标题、正文、标签和图片。</p>
            )}
            {message && <p className="message">{message}</p>}
          </section>
        </div>
      </section>
    </main>
  );
}
```

- [ ] **Step 5: Replace styles with the full tool layout**

Modify `src/client/styles.css`:

```css
:root {
  color: #1b1d23;
  background: #f7f5f2;
  font-family:
    Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
}

button,
textarea,
select,
input {
  font: inherit;
}

button {
  border: 0;
  border-radius: 6px;
  background: #1f6f68;
  color: #fff;
  cursor: pointer;
  min-height: 40px;
  padding: 0 14px;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

input,
select,
textarea {
  width: 100%;
  border: 1px solid #d4d0c8;
  border-radius: 6px;
  background: #fff;
  color: #1b1d23;
  padding: 10px 12px;
}

label {
  font-weight: 700;
}

.app-shell {
  min-height: 100vh;
  padding: 28px;
}

.workspace {
  max-width: 1200px;
  margin: 0 auto;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.topbar h1 {
  margin: 0 0 6px;
  font-size: 28px;
}

.topbar p {
  margin: 0;
  color: #65615a;
}

.layout {
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
  gap: 18px;
  align-items: start;
}

.panel {
  display: grid;
  gap: 12px;
  padding: 18px;
  border: 1px solid #e3ded5;
  border-radius: 8px;
  background: #fffdfa;
}

.editor h2,
.insights h3 {
  margin: 0;
}

.title-options {
  display: grid;
  gap: 8px;
}

.title-options button {
  background: #e9f2ef;
  color: #1f4f4a;
  text-align: left;
}

.title-options button.selected {
  background: #1f6f68;
  color: #fff;
}

.insights {
  display: grid;
  gap: 8px;
  border-top: 1px solid #ece6dc;
  padding-top: 12px;
}

.insights ul {
  margin: 0;
  padding-left: 18px;
}

.empty,
.message {
  color: #65615a;
}

@media (max-width: 820px) {
  .app-shell {
    padding: 16px;
  }

  .layout {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 6: Run UI tests and build**

Run:

```bash
npm test -- tests/client/App.test.tsx
npm run build
```

Expected: PASS.

- [ ] **Step 7: Commit UI**

```bash
git add src/client tests/client/App.test.tsx
git commit -m "feat: build AI draft workbench UI"
```

## Task 8: Publish Preparation Button, Smoke Verification, And Run Notes

**Files:**
- Modify: `src/client/api.ts`
- Modify: `src/client/App.tsx`
- Create: `README.md`
- Test: `tests/client/App.test.tsx`

- [ ] **Step 1: Extend UI test for prepare publish**

Modify `tests/client/App.test.tsx` so the fetch stub includes:

```tsx
if (url === "/api/drafts/draft_1/prepare-publish" && init?.method === "POST") {
  return new Response(
    JSON.stringify({
      id: "run_1",
      draftId: "draft_1",
      status: "started",
      message: "Opening creator center",
      createdAt: new Date().toISOString()
    }),
    { status: 202, headers: { "Content-Type": "application/json" } }
  );
}
```

Add this assertion after saving:

```tsx
fireEvent.click(screen.getByRole("button", { name: "打开创作中心并填充" }));

await waitFor(() => {
  expect(screen.getByText("已启动填充流程：Opening creator center")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run UI test to verify failure**

Run:

```bash
npm test -- tests/client/App.test.tsx
```

Expected: FAIL because the prepare-publish API client and button do not exist.

- [ ] **Step 3: Add prepare-publish API client**

Modify `src/client/api.ts`:

```ts
import {
  automationRunSchema,
  draftSchema,
  generatedNoteSchema,
  type AutomationRun,
  type Draft,
  type GeneratedNote,
  type NoteTemplate,
  type UpsertDraftInput
} from "../shared/schemas";

async function parseJson<T>(response: Response, parser: { parse(value: unknown): T }) {
  const data = (await response.json()) as unknown;
  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : "Request failed";
    throw new Error(message);
  }
  return parser.parse(data);
}

export async function generateDraft(topic: string, template: NoteTemplate): Promise<GeneratedNote> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, template })
  });
  return parseJson(response, generatedNoteSchema);
}

export async function saveDraft(input: UpsertDraftInput): Promise<Draft> {
  const response = await fetch("/api/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  return parseJson(response, draftSchema);
}

export async function preparePublish(draftId: string): Promise<AutomationRun> {
  const response = await fetch(`/api/drafts/${draftId}/prepare-publish`, {
    method: "POST"
  });
  return parseJson(response, automationRunSchema);
}
```

- [ ] **Step 4: Add saved draft state and publish preparation button**

Modify `src/client/App.tsx` imports:

```tsx
import type { Draft, GeneratedNote, NoteTemplate } from "../shared/schemas";
import { generateDraft, preparePublish, saveDraft } from "./api";
```

Add state:

```tsx
const [savedDraft, setSavedDraft] = useState<Draft | null>(null);
```

Replace `handleSave` with:

```tsx
async function handleSave() {
  if (!generated) {
    setMessage("请先生成草稿");
    return;
  }
  const draft = await saveDraft({
    topic,
    template: generated.template,
    selectedTitle,
    titleOptions: generated.titleOptions,
    body,
    hashtags: hashtags.split(/\s+/).filter(Boolean),
    coverIdeas: generated.coverIdeas,
    factChecks: generated.factChecks,
    imagePaths: imagePaths
      .split("\n")
      .map((value) => value.trim())
      .filter(Boolean)
  });
  setSavedDraft(draft);
  setMessage("草稿已保存");
}
```

Add handler:

```tsx
async function handlePreparePublish() {
  if (!savedDraft) {
    setMessage("请先保存草稿");
    return;
  }
  const run = await preparePublish(savedDraft.id);
  setMessage(`已启动填充流程：${run.message}`);
}
```

Add button below the save button:

```tsx
<button type="button" onClick={handlePreparePublish} disabled={!savedDraft}>
  打开创作中心并填充
</button>
```

- [ ] **Step 5: Add README run notes**

Create `README.md`:

```md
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

   填写 `OPENAI_API_KEY`，必要时调整 `OPENAI_BASE_URL` 和 `OPENAI_MODEL`。

3. 启动：

   ```bash
   npm run dev
   ```

4. 打开：

   ```text
   http://127.0.0.1:5173
   ```

## 边界

- 不保存小红书账号密码。
- 不绕过登录、验证码、风控或平台限制。
- 不自动点击发布按钮。
- AI 生成内容需要人工确认事实、价格、功效、活动和合规表达。
```

- [ ] **Step 6: Run all verification**

Run:

```bash
npm test
npm run build
```

Expected: PASS.

- [ ] **Step 7: Start dev server for manual smoke**

Run:

```bash
npm run dev
```

Expected:

- Server logs `Workbench API listening on http://127.0.0.1:4317`.
- Vite serves `http://127.0.0.1:5173`.
- Opening the app shows the workbench as the first screen.

- [ ] **Step 8: Commit final app wiring**

```bash
git add README.md src/client tests/client/App.test.tsx
git commit -m "feat: prepare drafts for creator center"
```

## Final Verification Checklist

- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] `npm run dev` starts both server and client.
- [ ] Workbench opens at `http://127.0.0.1:5173`.
- [ ] A topic can generate an AI draft when `.env` has a valid key.
- [ ] Draft editing and saving works.
- [ ] Prepare publish opens a persistent browser profile.
- [ ] The tool stops before the final Xiaohongshu publish action.
