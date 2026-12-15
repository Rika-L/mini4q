import { stripLoneSurrogates } from "@/lib/file-name";

/**
 * 按测量函数把文本截断到最大宽度内，末尾加省略号。
 * 用二分查找最大可容纳长度，把逐字符测量的 O(n²) 降为 O(n log n)。
 * measure 必须接受任意子串并返回其像素宽度。
 */
export function truncateToWidth(text: string, maxWidth: number, measure: (value: string) => number): string {
  // 导入数据可能含孤立代理项；先清洗，避免未截断时把无效 UTF-16 写进导出文案。
  // 文案来自持久化/外部输入；非字符串会让 stripLoneSurrogates 的 replace 抛 TypeError 中断导出。
  const source = stripLoneSurrogates(typeof text === "string" ? text : "");
  // 非法宽度（NaN/负数）下任何文本都不可能"适配"，与其把标签全截成省略号，不如原样返回。
  if (!Number.isFinite(maxWidth) || maxWidth < 0) return source;
  const fullWidth = measure(source);
  if (!Number.isFinite(fullWidth) || fullWidth <= maxWidth) return source;
  const ellipsis = "…";
  // 与原有逐字符截断一致：至少保留 1 个字符再拼省略号。
  let low = 1;
  let high = source.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(source.slice(0, mid) + ellipsis) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  // 二分按 UTF-16 码元切分，可能把 emoji 的代理对截成半个字符；回退到完整字符边界。
  const last = source.charCodeAt(low - 1);
  if (isHighSurrogate(last)) {
    // 切口正好在高代理之后：若下一个码元是低代理，就凑成完整 emoji（宁可略超宽度也不乱码）；
    // 否则把孤立高代理退掉。
    if (low < source.length && isLowSurrogate(source.charCodeAt(low))) low++;
    else if (low > 1) low--;
    else return ellipsis;
  }
  return source.slice(0, low) + ellipsis;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}
