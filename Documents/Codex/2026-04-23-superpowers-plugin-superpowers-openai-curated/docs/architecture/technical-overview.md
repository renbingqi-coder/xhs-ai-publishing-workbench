# 小红书 AI 发布工作台技术总览

日期：2026-04-26

## 1. 目标与范围

这个项目是一个本地运行的小红书内容工作台，核心目标有两条：

1. 支持单条内容的 AI 生成、草稿编辑、自动填充与自动发布。
2. 支持多账号矩阵任务：账号池、人设化改写、时间窗口错峰调度、人工审核与自动发布。

它不是平台官方 API 集成，而是一个“**本地 Web 工作台 + 本地 API + Playwright 驱动真实浏览器**”的系统。发布动作最终发生在你本机拉起的 Chromium / Chrome 登录态里。

### 1.1 三分钟速读

如果你只想先建立一个靠谱的整体印象，这个项目可以压成 6 句话：

1. 它是一个本地运行的 React + Express 工具，不是云端 SaaS。
2. AI 负责生成内容草稿，但真正发布依赖 Playwright 驱动真实浏览器。
3. 单条发布和矩阵发布共用同一套草稿、发布器、数据库和本地文件目录。
4. 图片不会直接保存在数据库里，而是先缓存到 `data/uploads`，再由发布器上传到小红书。
5. 多账号不是靠保存账号密码，而是靠 `Profile Key -> 本地浏览器 profile 目录 -> 已登录会话` 这条映射。
6. 矩阵调度器当前是串行 worker，目标是稳定可控，不是极限并发。

### 1.2 这份文档怎么读

不同读者可以直接跳到最有用的段落：

- **第一次接手项目的人**：先读 `2. 系统总览`、`3. 代码地图`、`11. 推荐阅读顺序`
- **要排自动发布问题的人**：先读 `6. 关键运行链路`、`8. 关键设计约束`、`9. 故障排查入口`
- **要改矩阵任务或账号池的人**：先读 `4. 数据模型`、`6.6 矩阵任务生成与调度链路`、`7. API 总表`
- **要做功能扩展的人**：先读 `12. 运行手册` 和 `13. 扩展指南`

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

### 2.3 核心不变量

这几个约束几乎贯穿了整套实现，改任何关键流程前都应该先确认不会破坏它们：

1. **发布一定落在真实浏览器里完成**  
   系统可以准备草稿、排队、调度，但最终发布仍然是浏览器自动化行为。

2. **账号隔离靠 `Profile Key`，不是靠逻辑层切换用户**  
   一个账号对应一个 profile 目录，任何“复用默认浏览器上下文”的退路都容易串号。

3. **草稿是核心交换格式**  
   单条发布、矩阵子任务、自动发布运行记录，最终都围绕 draft 在流转。

4. **图片先本地缓存，再进入发布链路**  
   前端选图并不意味着小红书已拿到图片；真正上传发生在发布器执行时。

5. **矩阵任务先生成，再调度**  
   内容生成和发布时间执行是两段式流程，这使得审核、重试和错峰排期可以独立工作。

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

### 9.3 推荐排障顺序

如果现场一团乱，按这个顺序通常最快：

1. **先分清是哪条链路坏了**  
   是 AI 生成、草稿保存、登录态、图片上传、自动发布，还是矩阵调度。

2. **先看最新运行现场，而不是先猜代码**  
   优先看 `data/debug`、数据库状态、浏览器当前 URL 和账号登录状态。

3. **先确认输入和状态，再看自动化细节**  
   很多“发布失败”其实是账号失效、任务还没到时间、审核没放行，或者标题/图片不满足平台要求。

4. **最后才看页面交互兼容性**  
   当状态和输入都没问题时，再去怀疑小红书页面结构变化、浮层阻塞、按钮误判等自动化问题。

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

## 12. 运行手册

### 12.1 新机器第一次跑起来

建议按这个顺序：

1. `npm install`
2. `npm run playwright:install`
3. `cp .env.example .env`
4. 配好 `OPENAI_API_KEY`
5. 确认 Node 版本满足 `.nvmrc` / `package.json engines`
6. `npm run dev`
7. 打开前端页面，先验证 `/api/health`

如果这一步失败，先不要碰自动发布；先把 AI 生成、草稿保存和账号池列表跑通。

### 12.2 新增一个可发布账号

1. 在 `账号池` 创建账号
2. 填唯一的 `Profile Key`
3. 配人设、发布模式、时间窗口
4. 点击 `打开登录窗口`
5. 在拉起的浏览器里登录对应小红书账号
6. 回到工作台点 `检查登录状态`
7. 状态确认是 `active` 后，再用于单条发布或矩阵任务

### 12.3 验证自动发布链路

最稳的验证顺序是：

1. 先做**无图单条发布**
2. 再做**带图单条发布**
3. 再做**单账号矩阵任务**
4. 最后再做**多账号错峰矩阵任务**

这样出问题时，定位边界会清晰很多。

### 12.4 上线前或大改后回归建议

至少回归这几件事：

- `npm test`
- `npm run build`
- 生成一条单条草稿
- 用账号池里的真实账号做一次 `打开创作中心并填充`
- 做一次真实或准真实的 `准备并发布`
- 做一个只含 1 个账号的矩阵任务，确认调度器会推进状态

## 13. 扩展指南

### 13.1 如果要新增一个前端动作

推荐沿着这条线加：

1. 在 `src/shared/schemas.ts` 定义输入输出
2. 在 `src/client/api.ts` 加 typed API 方法
3. 在 `src/server/http/app.ts` 加路由
4. 在业务层模块里实现动作
5. 视风险补前后端测试

这样能保持“类型 -> API -> 业务实现”的边界清楚。

### 13.2 如果要新增一个矩阵状态

先一起改这几层，而不是只改数据库或只改 UI：

- `src/shared/schemas.ts`
- `src/server/drafts/draftRepository.ts`
- `src/server/matrix/service.ts`
- `src/server/matrix/scheduler.ts`
- 前端状态映射和列表筛选

矩阵状态是跨层约定，漏改一层就很容易出现“数据库变了，页面不认”或者“页面显示了，调度器不执行”。

### 13.3 如果要替换 AI Provider

当前实现是 OpenAI-compatible 抽象，因此优先检查：

1. 新 provider 是否兼容 chat completions
2. 返回 JSON 的稳定性如何
3. 是否还需要保留 repair prompt
4. 限流、额度、超时错误的表现是否变化

只要接口兼容，绝大多数改动应该收敛在配置和 `src/server/ai/generator.ts`。

### 13.4 如果小红书页面结构又变了

先改这两个地方，而不是到处散修：

- `src/server/automation/selectors.ts`
- `src/server/automation/publisher.ts`

前者负责集中维护定位器，后者负责状态推进和兜底策略。  
如果定位逻辑开始散落到多个模块，后面的兼容性维护成本会明显变差。
