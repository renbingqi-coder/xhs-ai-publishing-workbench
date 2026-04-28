import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type {
  AccountDetail,
  AccountProfileCheck,
  Draft,
  GeneratedNote,
  MatrixJob,
  MatrixJobItemSummary,
  NoteTemplate
} from "../shared/schemas";
import { normalizeXiaohongshuTitle } from "../shared/title";
import {
  checkAccountLogin,
  approveMatrixItem,
  createAccount,
  createMatrixJob,
  generateDraft,
  listAccounts,
  listMatrixJobs,
  listMatrixReviewQueue,
  listMatrixRuns,
  openAccountLogin,
  preparePublish,
  publishDraft,
  rebindAccountLogin,
  saveDraft,
  uploadImages
} from "./api";

const templates: Array<{ value: NoteTemplate; label: string }> = [
  { value: "auto", label: "自动" },
  { value: "shopping", label: "带货/商品种草" },
  { value: "local", label: "本地生活/探店" },
  { value: "knowledge", label: "知识干货" },
  { value: "personal", label: "个人 IP" }
];

const views = [
  { id: "single", label: "单条发布" },
  { id: "matrix", label: "矩阵发布" },
  { id: "accounts", label: "账号池" },
  { id: "review", label: "待审核" },
  { id: "runs", label: "运行记录" }
] as const;

const AUTH_STATUS_POLL_INTERVAL_MS = 5000;

type WorkspaceView = (typeof views)[number]["id"];

function parseImagePathLines(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function mergeImagePathLines(currentValue: string, uploadedPaths: string[]) {
  return Array.from(new Set([...parseImagePathLines(currentValue), ...uploadedPaths])).join("\n");
}

function getImageLabel(imagePath: string) {
  const segments = imagePath.split(/[\\/]/);
  return segments[segments.length - 1] || imagePath;
}

function toDateTimeLocalValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function describeLatestCheck(check: AccountProfileCheck | null) {
  if (!check) {
    return "未检查登录状态";
  }

  if (check.status === "ok") {
    return "已登录";
  }

  if (check.status === "expired") {
    return "登录失效";
  }

  return "待确认";
}

function describeSinglePublishAccount(
  account: AccountDetail | null,
  accountsLoaded: boolean,
  accountsCount: number
) {
  if (!accountsLoaded) {
    return "正在加载账号池...";
  }

  if (accountsCount === 0) {
    return "先去账号池绑定一个发布账号。";
  }

  if (!account) {
    return "从账号池中选择一个账号后，才能保存和发布这条内容。";
  }

  if (account.status === "paused") {
    return "这个账号当前已暂停，请先恢复后再发布。";
  }

  if (account.status === "login_expired") {
    return "这个账号登录已失效，请先在账号池重新绑定登录态。";
  }

  return account.latestCheck?.message
    ? `当前账号：${account.name}（${account.profileKey}）。${account.latestCheck.message}`
    : `当前账号：${account.name}（${account.profileKey}）。`;
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>("single");

  const [topic, setTopic] = useState("");
  const [template, setTemplate] = useState<NoteTemplate>("auto");
  const [generated, setGenerated] = useState<GeneratedNote | null>(null);
  const [selectedTitle, setSelectedTitle] = useState("");
  const [body, setBody] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [imagePaths, setImagePaths] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savedDraft, setSavedDraft] = useState<Draft | null>(null);
  const [preparingPublish, setPreparingPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [selectedSingleAccountId, setSelectedSingleAccountId] = useState("");
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const preparingPublishRef = useRef(false);
  const publishingRef = useRef(false);
  const draftVersionRef = useRef(0);
  const selectedImagePaths = parseImagePathLines(imagePaths);

  const [accounts, setAccounts] = useState<AccountDetail[]>([]);
  const [jobs, setJobs] = useState<MatrixJob[]>([]);
  const [reviewQueue, setReviewQueue] = useState<MatrixJobItemSummary[]>([]);
  const [runs, setRuns] = useState<MatrixJobItemSummary[]>([]);
  const [matrixPreviewItems, setMatrixPreviewItems] = useState<MatrixJobItemSummary[]>([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [reviewLoaded, setReviewLoaded] = useState(false);
  const [runsLoaded, setRunsLoaded] = useState(false);
  const [accountMessage, setAccountMessage] = useState("");
  const [matrixMessage, setMatrixMessage] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [creatingMatrixJob, setCreatingMatrixJob] = useState(false);
  const [reviewActionId, setReviewActionId] = useState<string | null>(null);
  const [accountActionKey, setAccountActionKey] = useState<string | null>(null);
  const [authDialogAccountId, setAuthDialogAccountId] = useState<string | null>(null);
  const [authDialogMessage, setAuthDialogMessage] = useState("");
  const [authPolling, setAuthPolling] = useState(false);
  const authPollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authPollRunIdRef = useRef(0);

  const [accountName, setAccountName] = useState("");
  const [profileKey, setProfileKey] = useState("");
  const [publishMode, setPublishMode] = useState<"auto" | "review">("review");
  const [defaultWindowStart, setDefaultWindowStart] = useState("18:00");
  const [defaultWindowEnd, setDefaultWindowEnd] = useState("22:00");
  const [accountTone, setAccountTone] = useState("");
  const [accountAudience, setAccountAudience] = useState("");
  const [accountStyleRules, setAccountStyleRules] = useState("");
  const [accountBannedPhrases, setAccountBannedPhrases] = useState("");
  const [accountTagPreferences, setAccountTagPreferences] = useState("");
  const [accountPromptTemplate, setAccountPromptTemplate] = useState("");

  const [matrixTopic, setMatrixTopic] = useState("");
  const [matrixSourceBrief, setMatrixSourceBrief] = useState("");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [matrixImagePaths, setMatrixImagePaths] = useState("");
  const [windowStart, setWindowStart] = useState(toDateTimeLocalValue(new Date()));
  const [windowEnd, setWindowEnd] = useState(toDateTimeLocalValue(new Date(Date.now() + 3 * 60 * 60 * 1000)));
  const selectedSingleAccount = accounts.find((account) => account.id === selectedSingleAccountId) ?? null;
  const authDialogAccount = accounts.find((account) => account.id === authDialogAccountId) ?? null;
  const singlePublishReady = selectedSingleAccount?.status === "active";
  const singlePublishAccountHelper = describeSinglePublishAccount(
    selectedSingleAccount,
    accountsLoaded,
    accounts.length
  );

  function invalidateDraftVersion() {
    draftVersionRef.current += 1;
  }

  function markDraftDirty() {
    setMessage((currentMessage) =>
      currentMessage === "草稿已保存" ||
      currentMessage.startsWith("已启动填充流程：") ||
      currentMessage.startsWith("自动发布完成：")
        ? ""
        : currentMessage
    );
    setSavedDraft(null);
    invalidateDraftVersion();
  }

  function resetGeneratedState() {
    setGenerated(null);
    setSelectedTitle("");
    setBody("");
    setHashtags("");
    setImagePaths("");
    setSavedDraft(null);
    invalidateDraftVersion();
  }

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const result = await listAccounts();
        if (cancelled) {
          return;
        }
        setAccounts(result);
        setAccountsLoaded(true);
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "账号池加载失败");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (authPollTimeoutRef.current) {
        clearTimeout(authPollTimeoutRef.current);
      }
      authPollRunIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!selectedSingleAccountId) {
      return;
    }

    if (!accounts.some((account) => account.id === selectedSingleAccountId)) {
      setSelectedSingleAccountId("");
    }
  }, [accounts, selectedSingleAccountId]);

  function requireSinglePublishAccount() {
    if (!selectedSingleAccount) {
      setMessage("请先从账号池选择发布账号");
      return null;
    }

    if (selectedSingleAccount.status === "paused") {
      setMessage("所选账号已暂停，请先恢复后再发布");
      return null;
    }

    if (selectedSingleAccount.status === "login_expired") {
      setMessage("所选账号登录已失效，请先重新绑定登录态");
      return null;
    }

    return selectedSingleAccount;
  }

  async function handleGenerate() {
    setLoading(true);
    setMessage("");
    resetGeneratedState();
    const requestDraftVersion = draftVersionRef.current;
    const requestTopic = topic;
    const requestTemplate = template;
    try {
      const note = await generateDraft(requestTopic, requestTemplate);
      if (requestDraftVersion !== draftVersionRef.current) {
        return;
      }
      setGenerated(note);
      setSelectedTitle(note.titleOptions[0]);
      setBody(note.body);
      setHashtags(note.hashtags.join(" "));
      setImagePaths("");
    } catch (error) {
      if (requestDraftVersion === draftVersionRef.current) {
        setMessage(error instanceof Error ? error.message : "生成失败");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!generated) {
      setMessage("请先生成草稿");
      return;
    }

    if (!requireSinglePublishAccount()) {
      return;
    }

    try {
      await persistDraft({ showSavedMessage: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
    }
  }

  async function persistDraft(options: { showSavedMessage: boolean }) {
    if (!generated) {
      throw new Error("请先生成草稿");
    }

    const saved = await saveDraft({
      topic,
      template: generated.template,
      selectedTitle,
      titleOptions: generated.titleOptions,
      body,
      hashtags: hashtags.split(/\s+/).filter(Boolean),
      coverIdeas: generated.coverIdeas,
      factChecks: generated.factChecks,
      imagePaths: selectedImagePaths
    });
    invalidateDraftVersion();
    setSavedDraft(saved);
    if (options.showSavedMessage) {
      setMessage("草稿已保存");
    }
    return saved;
  }

  async function handlePreparePublish() {
    if (preparingPublishRef.current || publishingRef.current) {
      return;
    }
    if (!generated) {
      setMessage("请先生成草稿");
      return;
    }

    const account = requireSinglePublishAccount();
    if (!account) {
      return;
    }

    setPreparingPublish(true);
    preparingPublishRef.current = true;
    let requestDraftVersion = draftVersionRef.current;
    try {
      const draftToPrepare = savedDraft ?? (await persistDraft({ showSavedMessage: false }));
      requestDraftVersion = draftVersionRef.current;
      const run = await preparePublish(draftToPrepare.id, account.id);
      if (requestDraftVersion === draftVersionRef.current) {
        setMessage(`已启动填充流程：${run.message}`);
      }
    } catch (error) {
      if (requestDraftVersion === draftVersionRef.current) {
        setMessage(error instanceof Error ? error.message : "启动填充失败");
      }
    } finally {
      setPreparingPublish(false);
      preparingPublishRef.current = false;
    }
  }

  async function handlePublish() {
    if (preparingPublishRef.current || publishingRef.current) {
      return;
    }
    if (!generated) {
      setMessage("请先生成草稿");
      return;
    }

    const account = requireSinglePublishAccount();
    if (!account) {
      return;
    }

    setPublishing(true);
    publishingRef.current = true;
    let requestDraftVersion = draftVersionRef.current;
    try {
      const draftToPublish = savedDraft ?? (await persistDraft({ showSavedMessage: false }));
      requestDraftVersion = draftVersionRef.current;
      const run = await publishDraft(draftToPublish.id, account.id);
      if (requestDraftVersion === draftVersionRef.current) {
        setMessage(`自动发布完成：${run.message}`);
      }
    } catch (error) {
      if (requestDraftVersion === draftVersionRef.current) {
        setMessage(error instanceof Error ? error.message : "自动发布失败");
      }
    } finally {
      setPublishing(false);
      publishingRef.current = false;
    }
  }

  async function handleImageSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (files.length === 0) {
      return;
    }

    setUploadingImages(true);
    markDraftDirty();
    try {
      const uploadedPaths = await uploadImages(files);
      setImagePaths((currentValue) => mergeImagePathLines(currentValue, uploadedPaths));
      setMessage(`已加入 ${uploadedPaths.length} 张图片`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "图片上传失败");
    } finally {
      setUploadingImages(false);
    }
  }

  async function loadAccountsSection() {
    const result = await listAccounts();
    setAccounts(result);
    setAccountsLoaded(true);
  }

  async function loadMatrixSection() {
    const [jobList, accountList] = await Promise.all([
      listMatrixJobs(),
      accountsLoaded ? Promise.resolve(accounts) : listAccounts()
    ]);
    setJobs(jobList);
    setJobsLoaded(true);
    if (!accountsLoaded) {
      setAccounts(accountList);
      setAccountsLoaded(true);
    }
  }

  async function loadReviewSection() {
    const queue = await listMatrixReviewQueue();
    setReviewQueue(queue);
    setReviewLoaded(true);
  }

  async function loadRunsSection() {
    const history = await listMatrixRuns();
    setRuns(history);
    setRunsLoaded(true);
  }

  async function handleViewChange(nextView: WorkspaceView) {
    setActiveView(nextView);
    try {
      if (nextView === "accounts" && !accountsLoaded) {
        await loadAccountsSection();
      }
      if (nextView === "matrix" && !jobsLoaded) {
        await loadMatrixSection();
      }
      if (nextView === "review" && !reviewLoaded) {
        await loadReviewSection();
      }
      if (nextView === "runs" && !runsLoaded) {
        await loadRunsSection();
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "加载失败";
      if (nextView === "accounts") {
        setAccountMessage(text);
      } else if (nextView === "matrix") {
        setMatrixMessage(text);
      } else if (nextView === "review") {
        setReviewMessage(text);
      } else {
        setMatrixMessage(text);
      }
    }
  }

  async function handleSaveAccount() {
    setSavingAccount(true);
    setAccountMessage("");
    try {
      const saved = await createAccount({
        name: accountName,
        profileKey,
        publishMode,
        defaultWindowStart,
        defaultWindowEnd,
        notes: "",
        persona: {
          tone: accountTone,
          audience: accountAudience,
          styleRules: accountStyleRules.split(/\n|,/).map((value) => value.trim()).filter(Boolean),
          bannedPhrases: accountBannedPhrases.split(/\n|,/).map((value) => value.trim()).filter(Boolean),
          tagPreferences: accountTagPreferences.split(/\n|,/).map((value) => value.trim()).filter(Boolean),
          promptTemplate: accountPromptTemplate
        }
      });
      setAccounts((current) => {
        const remaining = current.filter((item) => item.id !== saved.id);
        return [saved, ...remaining];
      });
      setAccountsLoaded(true);
      setAccountMessage("账号已保存");
    } catch (error) {
      setAccountMessage(error instanceof Error ? error.message : "账号保存失败");
    } finally {
      setSavingAccount(false);
    }
  }

  function upsertAccountDetail(nextAccount: AccountDetail) {
    setAccounts((current) => {
      const remaining = current.filter((item) => item.id !== nextAccount.id);
      return [nextAccount, ...remaining];
    });
    setAccountsLoaded(true);
  }

  function clearAuthPollTimeout() {
    if (authPollTimeoutRef.current) {
      clearTimeout(authPollTimeoutRef.current);
      authPollTimeoutRef.current = null;
    }
  }

  function stopAuthPolling() {
    authPollRunIdRef.current += 1;
    clearAuthPollTimeout();
    setAuthPolling(false);
  }

  function scheduleAuthStatusPoll(accountId: string, runId: number) {
    clearAuthPollTimeout();
    authPollTimeoutRef.current = setTimeout(() => {
      void runAuthStatusCheck(accountId, runId, { reschedule: true });
    }, AUTH_STATUS_POLL_INTERVAL_MS);
  }

  function updateAuthMessages(nextAccount: AccountDetail, fallback: string) {
    const nextMessage = nextAccount.latestCheck?.message ?? fallback;
    setAuthDialogMessage(nextMessage);
    setAccountMessage(nextMessage);
  }

  async function runAuthStatusCheck(
    accountId: string,
    runId: number,
    options: { reschedule: boolean }
  ) {
    if (authPollRunIdRef.current !== runId) {
      return;
    }

    clearAuthPollTimeout();
    setAuthPolling(true);
    try {
      const updated = await checkAccountLogin(accountId);
      if (authPollRunIdRef.current !== runId) {
        return;
      }
      upsertAccountDetail(updated);
      updateAuthMessages(updated, "账号状态已更新");
      if (updated.latestCheck?.status !== "ok" && options.reschedule) {
        scheduleAuthStatusPoll(accountId, runId);
      }
    } catch (error) {
      if (authPollRunIdRef.current === runId) {
        const text = error instanceof Error ? error.message : "账号登录检查失败";
        setAuthDialogMessage(text);
        setAccountMessage(text);
      }
    } finally {
      if (authPollRunIdRef.current === runId) {
        setAuthPolling(false);
      }
    }
  }

  function beginAuthPolling(accountId: string) {
    authPollRunIdRef.current += 1;
    const runId = authPollRunIdRef.current;
    scheduleAuthStatusPoll(accountId, runId);
  }

  async function handleCloudAuthAction(accountId: string, action: "open" | "rebind") {
    const actionKey = `${accountId}:${action}`;
    stopAuthPolling();
    setAuthDialogAccountId(accountId);
    setAuthDialogMessage(action === "rebind" ? "正在重新打开云端浏览器" : "正在启动云端浏览器");
    setAccountActionKey(actionKey);
    setAccountMessage("");
    try {
      const updated = action === "open" ? await openAccountLogin(accountId) : await rebindAccountLogin(accountId);
      upsertAccountDetail(updated);
      updateAuthMessages(updated, action === "open" ? "云端授权窗口已打开" : "云端授权窗口已重新打开");
      if (updated.latestCheck?.status !== "ok") {
        beginAuthPolling(accountId);
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "账号云端授权失败";
      setAuthDialogMessage(text);
      setAccountMessage(text);
    } finally {
      setAccountActionKey(null);
    }
  }

  function handleManualAuthCheck(accountId: string) {
    stopAuthPolling();
    const runId = authPollRunIdRef.current;
    void runAuthStatusCheck(accountId, runId, { reschedule: true });
  }

  function closeAuthDialog() {
    stopAuthPolling();
    setAuthDialogAccountId(null);
    setAuthDialogMessage("");
  }

  async function handleAccountLoginAction(
    accountId: string,
    action: "open" | "check" | "rebind"
  ) {
    const actionKey = `${accountId}:${action}`;
    setAccountActionKey(actionKey);
    setAccountMessage("");
    try {
      const updated =
        action === "open"
          ? await openAccountLogin(accountId)
          : action === "check"
            ? await checkAccountLogin(accountId)
            : await rebindAccountLogin(accountId);
      upsertAccountDetail(updated);
      setAccountMessage(updated.latestCheck?.message ?? "账号状态已更新");
    } catch (error) {
      setAccountMessage(error instanceof Error ? error.message : "账号登录操作失败");
    } finally {
      setAccountActionKey(null);
    }
  }

  async function handleCreateMatrixJob() {
    setCreatingMatrixJob(true);
    setMatrixMessage("");
    try {
      const result = await createMatrixJob({
        topic: matrixTopic,
        sourceBrief: matrixSourceBrief,
        accountIds: selectedAccountIds,
        imagePaths: parseImagePathLines(matrixImagePaths),
        windowStart: new Date(windowStart).toISOString(),
        windowEnd: new Date(windowEnd).toISOString()
      });
      setJobs((current) => [result.job, ...current.filter((job) => job.id !== result.job.id)]);
      setMatrixPreviewItems(result.items);
      setJobsLoaded(true);
      setMatrixMessage(`已为 ${result.items.length} 个账号生成矩阵任务`);
      const pendingItems = result.items.filter((item) => item.reviewStatus === "pending");
      if (pendingItems.length > 0) {
        setReviewQueue((current) => [...pendingItems, ...current.filter((item) => !pendingItems.some((pending) => pending.id === item.id))]);
        setReviewLoaded(true);
      }
    } catch (error) {
      setMatrixMessage(error instanceof Error ? error.message : "矩阵任务创建失败");
    } finally {
      setCreatingMatrixJob(false);
    }
  }

  async function handleApproveReviewItem(itemId: string) {
    setReviewActionId(itemId);
    setReviewMessage("");
    try {
      await approveMatrixItem(itemId);
      const [queue, history] = await Promise.all([listMatrixReviewQueue(), listMatrixRuns()]);
      setReviewQueue(queue);
      setRuns(history);
      setReviewLoaded(true);
      setRunsLoaded(true);
      setReviewMessage("已放行到发布队列");
    } catch (error) {
      setReviewMessage(error instanceof Error ? error.message : "审核放行失败");
    } finally {
      setReviewActionId(null);
    }
  }

  function toggleSelectedAccount(accountId: string) {
    setSelectedAccountIds((current) =>
      current.includes(accountId) ? current.filter((item) => item !== accountId) : [...current, accountId]
    );
  }

  const renderSingleView = () => (
    <div className="layout">
      <section className="panel composer">
        <label htmlFor="topic">一句话主题</label>
        <textarea
          id="topic"
          value={topic}
          onChange={(event) => {
            setTopic(event.target.value);
            markDraftDirty();
          }}
          placeholder="例如：春天通勤包推荐"
          rows={4}
        />

        <label htmlFor="template">模板类型</label>
        <select
          id="template"
          value={template}
          onChange={(event) => {
            setTemplate(event.target.value as NoteTemplate);
            markDraftDirty();
          }}
        >
          {templates.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <label htmlFor="single-account">发布账号</label>
        <select
          id="single-account"
          value={selectedSingleAccountId}
          onChange={(event) => {
            setSelectedSingleAccountId(event.target.value);
            setMessage((currentMessage) =>
              currentMessage === "请先从账号池选择发布账号" ||
              currentMessage === "所选账号已暂停，请先恢复后再发布" ||
              currentMessage === "所选账号登录已失效，请先重新绑定登录态"
                ? ""
                : currentMessage
            );
          }}
          disabled={!accountsLoaded && accounts.length === 0}
        >
          <option value="">{accountsLoaded ? "请选择账号" : "加载账号中..."}</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
        <p className="helper-text">{singlePublishAccountHelper}</p>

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
                  onClick={() => {
                    setSelectedTitle(title);
                    markDraftDirty();
                  }}
                >
                  {title}
                </button>
              ))}
            </div>

            <label htmlFor="selected-title">标题</label>
            <input
              id="selected-title"
              value={selectedTitle}
              onChange={(event) => {
                setSelectedTitle(normalizeXiaohongshuTitle(event.target.value));
                markDraftDirty();
              }}
            />

            <label htmlFor="body">正文</label>
            <textarea
              id="body"
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                markDraftDirty();
              }}
              rows={12}
            />

            <label htmlFor="hashtags">标签</label>
            <input
              id="hashtags"
              value={hashtags}
              onChange={(event) => {
                setHashtags(event.target.value);
                markDraftDirty();
              }}
            />

            <label htmlFor="image-paths">图片路径，一行一个</label>
            <div className="image-upload-row">
              <button
                type="button"
                className="secondary-button"
                onClick={() => imageInputRef.current?.click()}
                disabled={uploadingImages}
              >
                {uploadingImages ? "上传中" : "选择图片"}
              </button>
              <p className="helper-text">选中的图片会先缓存到本地，再用于自动填充创作中心。</p>
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={handleImageSelection}
            />
            <textarea
              id="image-paths"
              value={imagePaths}
              onChange={(event) => {
                setImagePaths(event.target.value);
                markDraftDirty();
              }}
              rows={4}
            />
            {selectedImagePaths.length > 0 && (
              <ul className="image-list" aria-label="已选图片">
                {selectedImagePaths.map((imagePath) => (
                  <li key={imagePath} className="image-list-item">
                    <span className="image-name">{getImageLabel(imagePath)}</span>
                    <span className="image-path">{imagePath}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="insights">
              <h3>封面建议</h3>
              <ul>
                {generated.coverIdeas.map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
              <h3>需要确认</h3>
              <ul>
                {generated.factChecks.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>

            <button type="button" onClick={handleSave} disabled={!singlePublishReady}>
              保存草稿
            </button>
            <button
              type="button"
              onClick={handlePreparePublish}
              disabled={!generated || preparingPublish || publishing || !singlePublishReady}
            >
              打开创作中心并填充
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={!generated || preparingPublish || publishing || !singlePublishReady}
            >
              {publishing ? "发布中" : "准备并发布"}
            </button>
          </>
        ) : (
          <p className="empty">生成后会在这里编辑标题、正文、标签和图片。</p>
        )}
        {message && <p className="message">{message}</p>}
      </section>
    </div>
  );

  const renderAccountsView = () => (
    <div className="matrix-layout">
      <section className="panel composer">
        <h2>账号池</h2>
        <label htmlFor="account-name">账号名称</label>
        <input id="account-name" value={accountName} onChange={(event) => setAccountName(event.target.value)} />

        <label htmlFor="profile-key">Profile Key</label>
        <input id="profile-key" value={profileKey} onChange={(event) => setProfileKey(event.target.value)} />

        <label htmlFor="publish-mode">发布模式</label>
        <select id="publish-mode" value={publishMode} onChange={(event) => setPublishMode(event.target.value as "auto" | "review")}>
          <option value="review">人工审核</option>
          <option value="auto">自动发布</option>
        </select>

        <label htmlFor="window-start-default">默认开始时间</label>
        <input id="window-start-default" type="time" value={defaultWindowStart} onChange={(event) => setDefaultWindowStart(event.target.value)} />

        <label htmlFor="window-end-default">默认结束时间</label>
        <input id="window-end-default" type="time" value={defaultWindowEnd} onChange={(event) => setDefaultWindowEnd(event.target.value)} />

        <label htmlFor="account-tone">账号语气</label>
        <input id="account-tone" value={accountTone} onChange={(event) => setAccountTone(event.target.value)} />

        <label htmlFor="account-audience">账号受众</label>
        <input id="account-audience" value={accountAudience} onChange={(event) => setAccountAudience(event.target.value)} />

        <label htmlFor="account-style-rules">风格规则</label>
        <textarea id="account-style-rules" value={accountStyleRules} onChange={(event) => setAccountStyleRules(event.target.value)} rows={3} />

        <label htmlFor="account-banned">禁用表达</label>
        <textarea id="account-banned" value={accountBannedPhrases} onChange={(event) => setAccountBannedPhrases(event.target.value)} rows={2} />

        <label htmlFor="account-tags">标签偏好</label>
        <textarea id="account-tags" value={accountTagPreferences} onChange={(event) => setAccountTagPreferences(event.target.value)} rows={2} />

        <label htmlFor="account-prompt-template">额外提示</label>
        <textarea id="account-prompt-template" value={accountPromptTemplate} onChange={(event) => setAccountPromptTemplate(event.target.value)} rows={3} />

        <button
          type="button"
          onClick={handleSaveAccount}
          disabled={
            savingAccount ||
            !accountName.trim() ||
            !profileKey.trim() ||
            !accountTone.trim() ||
            !accountAudience.trim()
          }
        >
          {savingAccount ? "保存中" : "保存账号"}
        </button>
        {accountMessage && <p className="message">{accountMessage}</p>}
      </section>

      <section className="panel editor">
        <h2>已绑定账号</h2>
        {accounts.length === 0 ? (
          <p className="empty">先新增一个矩阵账号，再回来创建批量任务。</p>
        ) : (
          <div className="stack-list">
            {accounts.map((account) => (
              <article key={account.id} className="summary-card">
                <div className="summary-header">
                  <strong>{account.name}</strong>
                  <span className="status-pill">{account.publishMode === "review" ? "审核" : "自动"}</span>
                </div>
                <p>{account.persona?.tone ?? "未配置人设"}</p>
                <p className="helper-text">Profile: {account.profileKey}</p>
                <p className="helper-text">登录状态: {describeLatestCheck(account.latestCheck)}</p>
                <p className="helper-text">{account.latestCheck?.message ?? "用云端扫码授权完成这个账号的小红书登录。"}</p>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleCloudAuthAction(account.id, "open")}
                    disabled={accountActionKey !== null}
                  >
                    {accountActionKey === `${account.id}:open` ? "打开中" : "云端扫码授权"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleAccountLoginAction(account.id, "check")}
                    disabled={accountActionKey !== null}
                  >
                    {accountActionKey === `${account.id}:check` ? "检查中" : "检查登录状态"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleCloudAuthAction(account.id, "rebind")}
                    disabled={accountActionKey !== null}
                  >
                    {accountActionKey === `${account.id}:rebind` ? "处理中" : "重新绑定云端授权"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  const renderMatrixView = () => (
    <div className="matrix-layout">
      <section className="panel composer">
        <h2>矩阵任务</h2>
        <label htmlFor="matrix-topic">主题 / Brief</label>
        <textarea id="matrix-topic" value={matrixTopic} onChange={(event) => setMatrixTopic(event.target.value)} rows={4} />

        <label htmlFor="matrix-source-brief">补充说明</label>
        <textarea id="matrix-source-brief" value={matrixSourceBrief} onChange={(event) => setMatrixSourceBrief(event.target.value)} rows={4} />

        <label htmlFor="matrix-image-paths">统一图片路径，一行一个</label>
        <textarea id="matrix-image-paths" value={matrixImagePaths} onChange={(event) => setMatrixImagePaths(event.target.value)} rows={3} />

        <label htmlFor="matrix-window-start">时间窗口开始</label>
        <input id="matrix-window-start" type="datetime-local" value={windowStart} onChange={(event) => setWindowStart(event.target.value)} />

        <label htmlFor="matrix-window-end">时间窗口结束</label>
        <input id="matrix-window-end" type="datetime-local" value={windowEnd} onChange={(event) => setWindowEnd(event.target.value)} />

        <fieldset className="account-select-group">
          <legend>目标账号</legend>
          {accounts.length === 0 ? (
            <p className="helper-text">先去账号池页配置账号。</p>
          ) : (
            accounts.map((account) => (
              <label key={account.id} className="checkbox-row">
                <input
                  type="checkbox"
                  checked={selectedAccountIds.includes(account.id)}
                  onChange={() => toggleSelectedAccount(account.id)}
                />
                <span>{account.name}</span>
              </label>
            ))
          )}
        </fieldset>

        <button
          type="button"
          onClick={handleCreateMatrixJob}
          disabled={creatingMatrixJob || !matrixTopic.trim() || selectedAccountIds.length === 0}
        >
          {creatingMatrixJob ? "生成中" : "生成矩阵任务"}
        </button>
        {matrixMessage && <p className="message">{matrixMessage}</p>}
      </section>

      <section className="panel editor">
        <h2>矩阵子任务</h2>
        {matrixPreviewItems.length === 0 ? (
          <p className="empty">生成后会在这里看到每个账号的差异化草稿和排期。</p>
        ) : (
          <div className="stack-list">
            {matrixPreviewItems.map((item) => (
              <article key={item.id} className="summary-card">
                <div className="summary-header">
                  <strong>{item.accountName}</strong>
                  <span className="status-pill">{item.reviewStatus}</span>
                </div>
                <p>{item.selectedTitle}</p>
                <p className="helper-text">{item.plannedPublishAt}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  const renderReviewView = () => (
    <section className="panel full-panel">
      <h2>待审核</h2>
      {reviewQueue.length === 0 ? (
        <p className="empty">当前没有待审核的矩阵子任务。</p>
      ) : (
        <div className="stack-list">
          {reviewQueue.map((item) => (
            <article key={item.id} className="summary-card">
              <div className="summary-header">
                <strong>{item.accountName}</strong>
                <span className="status-pill">{item.reviewStatus}</span>
              </div>
              <p>{item.topic}</p>
              <p>{item.selectedTitle}</p>
              <button
                type="button"
                onClick={() => handleApproveReviewItem(item.id)}
                disabled={reviewActionId === item.id}
              >
                {reviewActionId === item.id ? "放行中" : "通过并排队"}
              </button>
            </article>
          ))}
        </div>
      )}
      {reviewMessage && <p className="message">{reviewMessage}</p>}
    </section>
  );

  const renderRunsView = () => (
    <section className="panel full-panel">
      <h2>运行记录</h2>
      {runs.length === 0 ? (
        <p className="empty">矩阵任务排队、执行和失败记录会显示在这里。</p>
      ) : (
        <div className="stack-list">
          {runs.map((item) => (
            <article key={item.id} className="summary-card">
              <div className="summary-header">
                <strong>{item.accountName}</strong>
                <span className="status-pill">{item.runStatus}</span>
              </div>
              <p>{item.topic}</p>
              <p>{item.selectedTitle}</p>
              {item.errorMessage && <p className="helper-text">{item.errorMessage}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  );

  const renderAuthDialog = () => {
    if (!authDialogAccount) {
      return null;
    }

    return (
      <div className="modal-backdrop">
        <section
          className="auth-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={`${authDialogAccount.name} 云端授权`}
        >
          <div className="dialog-header">
            <div>
              <h2>云端扫码授权</h2>
              <p className="helper-text">
                每个账号会使用服务端独立浏览器 Profile。打开后在这里扫码登录，登录态会保存在服务器上用于后续自动发布。
              </p>
            </div>
            <button type="button" className="secondary-button" onClick={closeAuthDialog}>
              关闭
            </button>
          </div>

          <div className="auth-preview">
            {authDialogAccount.loginPreview ? (
              <img
                src={authDialogAccount.loginPreview.imageDataUrl}
                alt={`${authDialogAccount.name} 云端登录预览`}
              />
            ) : (
              <p className="empty">正在获取云端登录页预览。</p>
            )}
          </div>

          {authDialogMessage && <p className="message">{authDialogMessage}</p>}
          <div className="inline-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => handleManualAuthCheck(authDialogAccount.id)}
              disabled={authPolling || accountActionKey !== null}
            >
              {authPolling ? "检查中" : "检查登录状态"}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void handleCloudAuthAction(authDialogAccount.id, "rebind")}
              disabled={accountActionKey !== null}
            >
              {accountActionKey === `${authDialogAccount.id}:rebind` ? "处理中" : "重新打开云端浏览器"}
            </button>
          </div>
        </section>
      </div>
    );
  };

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <h1>小红书 AI 发布工作台</h1>
            <p>单条草稿和矩阵发布现在都能在这一个本地工作台里跑起来。</p>
          </div>
        </header>

        <div className="view-tabs" role="tablist" aria-label="工作台视图">
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={activeView === view.id}
              className={activeView === view.id ? "tab-active" : ""}
              onClick={() => {
                void handleViewChange(view.id);
              }}
            >
              {view.label}
            </button>
          ))}
        </div>

        {activeView === "single" && renderSingleView()}
        {activeView === "accounts" && renderAccountsView()}
        {activeView === "matrix" && renderMatrixView()}
        {activeView === "review" && renderReviewView()}
        {activeView === "runs" && renderRunsView()}
      </section>
      {renderAuthDialog()}
    </main>
  );
}
