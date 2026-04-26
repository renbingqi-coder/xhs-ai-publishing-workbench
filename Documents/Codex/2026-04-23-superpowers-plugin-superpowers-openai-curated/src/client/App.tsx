import { useRef, useState, type ChangeEvent } from "react";
import type { Draft, GeneratedNote, NoteTemplate } from "../shared/schemas";
import { generateDraft, preparePublish, publishDraft, saveDraft, uploadImages } from "./api";

const templates: Array<{ value: NoteTemplate; label: string }> = [
  { value: "auto", label: "自动" },
  { value: "shopping", label: "带货/商品种草" },
  { value: "local", label: "本地生活/探店" },
  { value: "knowledge", label: "知识干货" },
  { value: "personal", label: "个人 IP" }
];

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
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savedDraft, setSavedDraft] = useState<Draft | null>(null);
  const [preparingPublish, setPreparingPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const preparingPublishRef = useRef(false);
  const publishingRef = useRef(false);
  const draftVersionRef = useRef(0);
  const selectedImagePaths = parseImagePathLines(imagePaths);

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

    setPreparingPublish(true);
    preparingPublishRef.current = true;
    let requestDraftVersion = draftVersionRef.current;
    try {
      const draftToPrepare = savedDraft ?? (await persistDraft({ showSavedMessage: false }));
      requestDraftVersion = draftVersionRef.current;
      const run = await preparePublish(draftToPrepare.id);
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

    setPublishing(true);
    publishingRef.current = true;
    let requestDraftVersion = draftVersionRef.current;
    try {
      const draftToPublish = savedDraft ?? (await persistDraft({ showSavedMessage: false }));
      requestDraftVersion = draftVersionRef.current;
      const run = await publishDraft(draftToPublish.id);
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
                    setSelectedTitle(event.target.value);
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

                <button type="button" onClick={handleSave}>
                  保存草稿
                </button>
                <button
                  type="button"
                  onClick={handlePreparePublish}
                  disabled={!generated || preparingPublish || publishing}
                >
                  打开创作中心并填充
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={!generated || preparingPublish || publishing}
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
      </section>
    </main>
  );
}
