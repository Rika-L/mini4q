/**
 * 按测量函数把文本截断到最大宽度内，末尾加省略号。
 * 用二分查找最大可容纳长度，把逐字符测量的 O(n²) 降为 O(n log n)。
 * measure 必须接受任意子串并返回其像素宽度。
 */
export function truncateToWidth(text: string, maxWidth: number, measure: (value: string) => number): string {
  if (measure(text) <= maxWidth) return text;
  const ellipsis = "…";
  // 与原有逐字符截断一致：至少保留 1 个字符再拼省略号。
  let low = 1;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(text.slice(0, mid) + ellipsis) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  // 二分按 UTF-16 码元切分，可能把 emoji 的代理对截成半个字符；回退到完整字符边界。
  while (low > 1 && isLoneHighSurrogate(text.charCodeAt(low - 1))) low--;
  return text.slice(0, low) + ellipsis;
}

function isLoneHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}
