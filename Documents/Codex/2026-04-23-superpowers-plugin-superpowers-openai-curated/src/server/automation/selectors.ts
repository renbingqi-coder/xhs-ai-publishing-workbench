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
