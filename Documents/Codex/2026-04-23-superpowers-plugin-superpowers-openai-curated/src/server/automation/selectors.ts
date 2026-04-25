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
