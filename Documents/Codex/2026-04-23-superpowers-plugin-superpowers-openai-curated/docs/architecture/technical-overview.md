# 小红书 AI 发布工作台技术总览

日期：2026-04-26

## 1. 目标与范围

这个项目是一个本地运行的小红书内容工作台，核心目标有两条：

1. 支持单条内容的 AI 生成、草稿编辑、自动填充与自动发布。
2. 支持多账号矩阵任务：账号池、人设化改写、时间窗口错峰调度、人工审核与自动发布。

它不是平台官方 API 集成，而是一个“**本地 Web 工作台 + 本地 API + Playwright 驱动真实浏览器**”的系统。发布动作最终发生在你本机拉起的 Chromium / Chrome 登录态里。

## 2. 系统总览

### 2.1 架构图

```mermaid
graph TD
    User["用户"] --> Browser["本地浏览器 / In-App Browser"]
    Browser --> Frontend["React 工作台<br/>src/client/App.tsx"]
    Frontend --> Api["Express API<br/>src/server/http/app.ts"]

    Api --> Repo["Draft Repository<br/>src/server/drafts/draftRepository.ts"]
    Repo --> Sqlite["SQLite<br/>data/workbench.sqlite"]

    Api --> AI["AI 生成层<br/>src/server/ai/generator.ts"]
    AI --> LLM["DeepSeek / OpenAI-compatible API"]

    Api --> Uploads["图片缓存存储<br/>src/server/uploads/imageUploadStore.ts"]
    Uploads --> UploadDir["data/uploads"]

    Api --> Publisher["自动发布器<br/>src/server/automation/publisher.ts"]
    Publisher --> Profiles["浏览器 Profile 目录<br/>data/browser-profile/<profileKey>"]
    Publisher --> XHS["小红书创作中心"]

    Api --> Login["账号登录管理器<br/>src/server/accounts/loginManager.ts"]
    Login --> Profiles

    Scheduler["矩阵调度器<br/>src/server/matrix/scheduler.ts"] --> Repo
    Scheduler --> Publisher
    Scheduler --> MatrixService["矩阵服务<br/>src/server/matrix/service.ts"]
    MatrixService --> Repo
    MatrixService --> AI

    Publisher --> Debug["失败快照 / 文本<br/>data/debug"]
```

### 2.2 运行时分层

- **前端层**：React 单页工作台，负责单条发布、矩阵任务、账号池、待审核、运行记录。
- **HTTP API 层**：Express 路由，负责参数校验、状态查询、触发业务动作。
- **业务层**：
  - AI 生成
  - 矩阵任务生成与调度
  - 登录态管理
  - 自动发布
- **持久化层**：SQLite + 本地文件目录。
- **外部依赖**：
  - DeepSeek / OpenAI-compatible LLM
  - 小红书创作中心网页

## 3. 代码地图

### 3.1 前端

| 模块 | 作用 |
| --- | --- |
| `src/client/App.tsx` | 主工作台 UI，包含单条发布、矩阵发布、账号池、待审核、运行记录 |
| `src/client/api.ts` | 前端到本地 API 的 typed fetch 封装 |
| `src/client/styles.css` | 工作台样式 |

### 3.2 后端入口与配置

| 模块 | 作用 |
| --- | --- |
| `src/server/index.ts` | 组装所有服务，启动 Express 和矩阵调度器 |
| `src/server/config.ts` | 读取 `.env`，解析端口、数据库、上传目录、调度间隔、AI 配置 |
| `src/server/http/app.ts` | HTTP 路由、CORS、请求校验、响应输出 |

### 3.3 内容生成与发布

| 模块 | 作用 |
| --- | --- |
| `src/server/ai/generator.ts` | LLM 调用、JSON 修复、单条和矩阵内容生成 |
| `src/server/ai/prompt.ts` | 单条提示词、矩阵提示词、修复提示词 |
| `src/server/automation/publisher.ts` | Playwright 发布器，负责填充、切页、上传图片、点击发布 |
| `src/server/automation/selectors.ts` | 小红书创作中心关键选择器 |

### 3.4 账号矩阵

| 模块 | 作用 |
| --- | --- |
| `src/server/accounts/loginManager.ts` | 打开登录窗口、检查登录状态、重新绑定登录态 |
| `src/server/matrix/service.ts` | 账号人设内容生成、矩阵 job/item 创建、审核/重试、看板聚合 |
| `src/server/matrix/scheduler.ts` | 到点扫描待发布任务并串行执行 |

### 3.5 持久化与共享类型

| 模块 | 作用 |
| --- | --- |
| `src/server/db/connection.ts` | SQLite 打开与 schema migration |
| `src/server/drafts/draftRepository.ts` | drafts / automation_runs / accounts / matrix_jobs / matrix_job_items 的统一仓储 |
| `src/server/uploads/imageUploadStore.ts` | 本地图片缓存写入 |
| `src/shared/schemas.ts` | 前后端共享的 Zod schema 与类型 |
| `src/shared/title.ts` | 小红书标题长度规范化（20 字） |

## 4. 数据模型

### 4.1 实体关系图

```mermaid
erDiagram
    DRAFTS ||--o{ AUTOMATION_RUNS : "has"
    ACCOUNTS ||--|| ACCOUNT_PERSONAS : "owns"
    ACCOUNTS ||--o{ ACCOUNT_PROFILE_CHECKS : "records"
    MATRIX_JOBS ||--o{ MATRIX_JOB_ITEMS : "contains"
    ACCOUNTS ||--o{ MATRIX_JOB_ITEMS : "targets"
    DRAFTS ||--o{ MATRIX_JOB_ITEMS : "backs"
    AUTOMATION_RUNS ||--o| MATRIX_JOB_ITEMS : "last_run"

    DRAFTS {
      text id PK
      text topic
      text template
      text selected_title
      text status
    }

    AUTOMATION_RUNS {
      text id PK
      text draft_id FK
      text status
      text message
      text created_at
    }

    ACCOUNTS {
      text id PK
      text name
      text profile_key UK
      text publish_mode
      text status
    }

    ACCOUNT_PERSONAS {
      text id PK
      text account_id FK
      text tone
      text audience
    }

    ACCOUNT_PROFILE_CHECKS {
      text id PK
      text account_id FK
      text status
      text checked_at
    }

    MATRIX_JOBS {
      text id PK
      text topic
      text window_start
      text window_end
      text status
    }

    MATRIX_JOB_ITEMS {
      text id PK
      text matrix_job_id FK
      text account_id FK
      text draft_id FK
      text planned_publish_at
      text review_status
      text run_status
    }
```

### 4.2 关键状态

#### Draft 状态

- `draft`
- `ready`
- `filled`
- `published`
- `failed`

#### Automation Run 状态

- `started`
- `waiting_login`
- `filled`
- `published`
- `failed`
- `cancelled`

#### Matrix Item 状态

分成两层：

- `reviewStatus`
  - `not_required`
  - `pending`
  - `approved`
  - `rejected`
  - `expired`
- `runStatus`
  - `queued`
  - `running`
  - `succeeded`
  - `failed`
  - `skipped`

## 5. 本地目录结构

| 路径 | 作用 |
| --- | --- |
| `data/workbench.sqlite` | 主数据库 |
| `data/uploads` | 前端选图后缓存到本地的图片文件 |
| `data/browser-profile` | 自动发布与账号登录使用的浏览器 profile 根目录 |
| `data/browser-profile/<profileKey>` | 某个矩阵账号专属的浏览器登录态 |
| `data/debug` | 自动发布失败时的截图与页面文本快照 |

## 6. 关键运行链路

### 6.1 单条草稿生成链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant FE as React 工作台
    participant API as Express API
    participant GEN as AI Generator
    participant LLM as DeepSeek / LLM

    U->>FE: 输入主题并点击“生成草稿”
    FE->>API: POST /api/generate
    API->>GEN: generateNote(topic, template)
    GEN->>LLM: chat.completions.create(prompt)
    LLM-->>GEN: JSON 字符串
    GEN->>GEN: Zod 解析 / 必要时 repair prompt 修复
    GEN-->>API: GeneratedNote
    API-->>FE: titleOptions/body/hashtags/coverIdeas/factChecks
    FE-->>U: 展示可编辑草稿
```

### 6.2 单条自动发布链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant FE as React 工作台
    participant API as Express API
    participant Repo as Repository
    participant PUB as Publisher
    participant XHS as 小红书创作中心

    U->>FE: 选择账号池中的发布账号
    U->>FE: 点击“准备并发布”
    FE->>API: POST /api/drafts
    API->>Repo: createDraft(...)
    Repo-->>API: Draft
    API-->>FE: Draft
    FE->>API: POST /api/drafts/:id/publish { accountId }
    API->>Repo: getAccount(accountId)
    API->>PUB: publishDraft(draftId, profileKey)
    PUB->>XHS: 打开创作中心
    PUB->>XHS: 根据内容切图文/长文流
    PUB->>XHS: 上传图片 / 填标题 / 填正文 / 填标签
    PUB->>XHS: 点击发布（必要时补一次点击）
    XHS-->>PUB: 成功页 / 发布成功信号
    PUB->>Repo: createAutomationRun(published)
    PUB->>Repo: setDraftStatus(published)
    PUB-->>API: Run
    API-->>FE: 发布成功
```

### 6.3 单条发布页内部状态图

```mermaid
flowchart TD
    A["生成草稿"] --> B["编辑标题 / 正文 / 标签 / 图片"]
    B --> C["选择发布账号"]
    C --> D{"账号状态"}
    D -->|active| E["允许保存 / 填充 / 发布"]
    D -->|paused| F["提示账号已暂停"]
    D -->|login_expired| G["提示重新绑定登录态"]
```

### 6.4 图片上传与图文发布链路

```mermaid
flowchart TD
    A["前端选择图片"] --> B["POST /api/uploads/images"]
    B --> C["写入 data/uploads"]
    C --> D["草稿保存本地缓存路径"]
    D --> E["发布器 setInputFiles(imagePaths)"]
    E --> F["等待上传完成信号消失"]
    F --> G["填充标题 / 正文 / 标签"]
    G --> H["点击发布"]
```

### 6.5 账号登录态管理链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant FE as 账号池页面
    participant API as Express API
    participant LM as Login Manager
    participant Profile as 浏览器 Profile
    participant XHS as 小红书创作中心
    participant Repo as Repository

    U->>FE: 打开登录窗口 / 检查登录状态 / 重新绑定登录态
    FE->>API: POST /api/accounts/:id/open-login|check-login|rebind-login
    API->>LM: runLoginAction(accountId, action)
    LM->>Profile: launchPersistentContext(profileKey)
    LM->>XHS: 打开 creatorUrl
    LM->>LM: 检测 ready selectors / login selectors / login URL
    LM->>Repo: recordAccountProfileCheck(...)
    LM->>Repo: syncAccountStatus(...)
    LM-->>API: AccountDetail
    API-->>FE: 最新登录状态
```

### 6.6 矩阵任务生成与调度链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant FE as React 工作台
    participant API as Express API
    participant Matrix as Matrix Service
    participant Repo as Repository
    participant AI as AI Generator
    participant SCH as Matrix Scheduler
    participant PUB as Publisher

    U->>FE: 创建矩阵任务（主题、账号、时间窗口）
    FE->>API: POST /api/matrix-jobs
    API->>Matrix: createJob(input)
    Matrix->>Repo: createMatrixJob(...)
    loop 每个账号
        Matrix->>AI: generateMatrixNote(topic + persona)
        AI-->>Matrix: GeneratedNote
        Matrix->>Repo: createDraft(...)
        Matrix->>Repo: createMatrixJobItem(...)
    end
    Matrix->>Repo: setMatrixJobStatus(scheduled)
    Matrix-->>API: job + items
    API-->>FE: 展示子任务

    loop 每 30 秒
        SCH->>Repo: listDueMatrixItems(now)
        SCH->>SCH: 过滤 queued + 可执行 reviewStatus
        SCH->>Repo: mark item running
        SCH->>PUB: publishDraft(draftId, profileKey)
        alt 发布成功
            SCH->>Repo: mark item succeeded
        else 发布失败
            SCH->>Repo: mark item failed + errorMessage
        end
        SCH->>Matrix: syncJobStatus(matrixJobId)
    end
```

### 6.7 审核队列流转图

```mermaid
flowchart LR
    A["账号 publishMode = review"] --> B["createMatrixJobItem(reviewStatus=pending)"]
    B --> C["待审核页面"]
    C -->|通过并排队| D["reviewStatus=approved"]
    D --> E["runStatus=queued"]
    E --> F["调度器到点执行"]

    C -->|退回 / 拒绝| G["reviewStatus=rejected"]
    C -->|超出窗口未处理| H["reviewStatus=expired<br/>runStatus=skipped"]
```

## 7. API 总表

### 7.1 单条与公共能力

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查 |
| `POST` | `/api/generate` | 生成单条草稿 |
| `POST` | `/api/drafts` | 保存草稿 |
| `PATCH` | `/api/drafts/:id` | 更新草稿 |
| `POST` | `/api/drafts/:id/prepare-publish` | 打开创作中心并填充（要求 `accountId`） |
| `POST` | `/api/drafts/:id/publish` | 直接自动发布（要求 `accountId`） |
| `POST` | `/api/uploads/images` | 上传本地图片到缓存目录 |

### 7.2 账号池

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/api/accounts` | 列出账号、人设、最新登录检查 |
| `POST` | `/api/accounts` | 创建账号 |
| `PATCH` | `/api/accounts/:id` | 更新账号 |
| `POST` | `/api/accounts/:id/open-login` | 打开该账号的登录窗口 |
| `POST` | `/api/accounts/:id/check-login` | 检查登录状态 |
| `POST` | `/api/accounts/:id/rebind-login` | 重新绑定登录态 |

### 7.3 矩阵

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/api/matrix-jobs` | 列出矩阵任务 |
| `POST` | `/api/matrix-jobs` | 创建矩阵任务 |
| `GET` | `/api/matrix-jobs/:id/items` | 查看某个矩阵任务的子任务 |
| `GET` | `/api/matrix-review-queue` | 查看待审核队列 |
| `POST` | `/api/matrix-items/:id/approve` | 放行待审核子任务 |
| `POST` | `/api/matrix-items/:id/reject` | 拒绝子任务 |
| `POST` | `/api/matrix-items/:id/retry` | 重试失败子任务 |
| `GET` | `/api/matrix-runs` | 查看矩阵运行记录 |

## 8. 关键设计约束

### 8.1 为什么要用 `Profile Key`

这个项目不保存小红书账号密码，也不试图程序化登录多个账号。  
它的策略是：

- 一个账号对应一个 `Profile Key`
- 一个 `Profile Key` 对应一个独立浏览器数据目录
- 发布或登录检查时，复用这个目录里的 cookies、localStorage 和登录态

所以 `Profile Key` 本质上是“某个矩阵账号的本地浏览器仓名”。

### 8.2 为什么自动发布会拉起真实浏览器

因为系统最终操作的是小红书创作中心网页，而不是官方发布 API。  
因此必须：

- 打开真实创作中心页面
- 复用真人已登录的 profile
- 用 Playwright 去完成上传、填充和点击发布

### 8.3 为什么矩阵调度器是串行的

第一版刻意只做一个 worker，原因是稳定性优先：

- 避免多个浏览器实例同时抢资源
- 降低账号串号风险
- 让失败定位更直接

所以现在它更像“稳妥的排队发布器”，而不是高并发群发器。

## 9. 故障排查入口

### 9.1 自动发布失败时先看哪里

1. `data/debug/*.txt`
   - 记录失败时的 URL 和页面文本
2. `data/debug/*.png`
   - 记录失败现场截图
3. `data/workbench.sqlite`
   - 查 `automation_runs`、`drafts`、`matrix_job_items`
4. `data/browser-profile/<profileKey>`
   - 看账号登录态是否复用正确

### 9.2 常见故障类型

| 现象 | 常见原因 |
| --- | --- |
| 生成失败 | `.env` 里 AI key / provider / 余额问题 |
| `Failed to fetch` | 前后端端口或 CORS 配置问题 |
| 打开创作中心后停在登录页 | 对应 `profileKey` 的登录态已失效 |
| 图文页卡住不发 | 页面浮层、上传未完成、平台交互形态变化 |
| 单条发布按钮灰掉 | 未选择账号，或账号状态不是 `active` |
| 矩阵任务不执行 | 计划时间未到、子任务仍在 `pending`、调度器未启动 |

## 10. 当前默认运行方式

### 10.1 常用脚本

```bash
npm run dev
npm run build
npm test
```

### 10.2 默认配置来源

主要由 `src/server/config.ts` 解析：

- `PORT`
- `DATABASE_PATH`
- `UPLOADS_DIR`
- `DEBUG_DIR`
- `BROWSER_PROFILE_DIR`
- `MATRIX_SCHEDULER_INTERVAL_MS`
- `XHS_CREATOR_URL`
- `OPENAI_API_KEY`
- `OPENAI_BASE_URL`
- `OPENAI_MODEL`

默认 provider 已切到 DeepSeek 的 OpenAI-compatible 接口：

- `OPENAI_BASE_URL=https://api.deepseek.com/v1`
- `OPENAI_MODEL=deepseek-chat`

## 11. 推荐阅读顺序

如果你是新接手这个项目，建议按这个顺序读：

1. `README.md`
2. `src/server/index.ts`
3. `src/client/App.tsx`
4. `src/server/http/app.ts`
5. `src/server/automation/publisher.ts`
6. `src/server/matrix/service.ts`
7. `src/server/matrix/scheduler.ts`
8. `src/server/drafts/draftRepository.ts`

这样能最快建立“页面 -> API -> 数据 -> 自动发布”的完整心智模型。
