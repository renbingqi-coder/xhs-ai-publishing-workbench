export const XIAOHONGSHU_TITLE_MAX_CHARS = 20;

export function normalizeXiaohongshuTitle(title: string, maxChars = XIAOHONGSHU_TITLE_MAX_CHARS) {
  const trimmed = title.trim();
  const characters = Array.from(trimmed);

  if (characters.length <= maxChars) {
    return trimmed;
  }

  return characters.slice(0, maxChars).join("").trim();
}
