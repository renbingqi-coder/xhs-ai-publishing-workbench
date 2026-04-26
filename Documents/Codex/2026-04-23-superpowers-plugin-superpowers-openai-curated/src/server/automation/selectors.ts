export const creatorSelectors = {
  imageMode: [
    ".creator-tab:has-text('上传图文')",
    "[class*='creator-tab']:has-text('上传图文')",
    "button:has-text('上传图文')",
    "[role='tab']:has-text('上传图文')",
    "text=上传图文"
  ],
  longFormMode: [
    ".creator-tab:has-text('写长文')",
    "[class*='creator-tab']:has-text('写长文')",
    "button:has-text('写长文')",
    "[role='tab']:has-text('写长文')",
    "text=写长文"
  ],
  longFormCreate: [
    "button:has-text('新的创作')",
    "[role='button']:has-text('新的创作')",
    "text=新的创作"
  ],
  longFormFormat: [
    "button:has-text('一键排版')",
    "[role='button']:has-text('一键排版')",
    "text=一键排版"
  ],
  longFormNextStep: [
    "button:has-text('下一步')",
    "[role='button']:has-text('下一步')",
    "text=下一步"
  ],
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
  publishTitle: [
    "input[placeholder*='填写标题']",
    "textarea[placeholder*='填写标题']",
    "input[placeholder*='标题']",
    "textarea[placeholder*='标题']"
  ],
  publishBody: [
    "textarea[placeholder*='输入正文描述']",
    "textarea[placeholder*='分享']",
    "[contenteditable='true'][placeholder*='输入正文描述']",
    "[contenteditable='true'][aria-label*='描述']"
  ],
  publishButton: [
    "button:has-text('发布')",
    "[role='button']:has-text('发布')",
    "text=发布"
  ],
  publishSuccess: [
    "text=发布成功"
  ],
  imageUploading: [
    "[data-testid='uploading-indicator']",
    "[aria-busy='true']",
    "text=上传中",
    "text=正在上传",
    "text=处理中",
    "[class*='upload']:has-text('上传中')",
    "[class*='progress']:has-text('上传')"
  ],
  tags: ["input[aria-label='标签']", "input[placeholder*='标签']"],
  fileInput: ["input[type='file'][aria-label='图片上传']", "input[type='file']"]
};
