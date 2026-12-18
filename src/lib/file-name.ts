/**
 * Windows 保留的设备名：即使带扩展名（CON.txt）也不能用作文件名，
 * 否则浏览器下载会被系统拒绝或写到虚拟设备上。大小写不敏感。
 */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/**
 * 移除不成对的 UTF-16 代理项（孤立 emoji 半字符）。
 * 控制字符正则只排除 Cc/Cf，孤立代理 Cs 会残留进文件名与图注，产生无效 Unicode。
 */
export function stripLoneSurrogates(text: string): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, "")
    .replace(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

/** 清理用户输入名称中的控制字符（换行、制表、零宽字符），保持单行显示与文件名安全 */
export function sanitizeTrackName(name: string): string {
  if (typeof name !== "string") return "";
  // 赛道名在 trackSchema 中上限 40 字，统一在这里截断，避免程序化改名/粘贴
  // 绕过输入框的 maxLength 后保存时校验失败。
  const cleaned = stripLoneSurrogates(name.replace(/[\p{Cc}\p{Cf}]/gu, "")).trim();
  let cut = cleaned.slice(0, 40);
  // 40 恰好落在 emoji 代理对中间时，回退一个码元，避免留下孤立的高代理。
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

/** 从文件名里去掉操作系统不允许的字符，并避开 Windows 保留设备名 */
export function safeFileName(name: string): string {
  if (typeof name !== "string") return "赛道";
  // 控制字符（换行/制表/零宽等）会破坏文件名显示，先移除；再替换系统禁用字符。
  const cleaned = stripLoneSurrogates(name.replace(/[\p{Cc}\p{Cf}]/gu, "")).replace(/[\\/:*?"<>|]+/g, "_").trim().replace(/[. ]+$/g, "");
  if (!cleaned) return "赛道";
  // 保留名前面加下划线，既不改变可读性也不会触发系统保留字解析
  // Windows 会忽略点号前的空格，"CON .txt" 仍指向保留设备 CON。
  const reservedBase = cleaned.replace(/ +(?=\.)/g, "");
  return WINDOWS_RESERVED.test(reservedBase) ? `_${cleaned}` : cleaned;
}

/** 本地时间口径的日期时间分量，供显示与搜索共用，避免 UTC/本地口径漂移。 */
export interface DateTimeParts {
  year: number;
  /** 1～12 */
  month: number;
  day: number;
  hours: number;
  minutes: number;
}

const DATE_PARTS_CACHE_LIMIT = 512;
const datePartsCache = new Map<string, DateTimeParts | null>();

/** 解析 ISO 时间的本地分量；非法日期返回 null。 */
export function localDateTimeParts(iso: string): DateTimeParts | null {
  if (typeof iso !== "string") return null;
  const cached = datePartsCache.get(iso);
  if (cached !== undefined) return cached;
  const date = new Date(iso);
  const parts = Number.isNaN(date.getTime()) ? null : {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hours: date.getHours(),
    minutes: date.getMinutes(),
  };
  // 赛道列表的 updatedAt 在搜索每次按键时都会重复解析；缓存同一时间戳的本地分量。
  // Map 命中不刷新顺序，超过上限时整体清空，避免长期编辑过程无界增长。
  if (datePartsCache.size >= DATE_PARTS_CACHE_LIMIT) datePartsCache.clear();
  datePartsCache.set(iso, parts);
  return parts;
}

/** 两位补零，供日期时间格式化与搜索索引共用。 */
export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** 日期时间的简短显示，如「12-08 18:30」 */
export function formatDateTime(iso: string): string {
  const parts = localDateTimeParts(iso);
  if (!parts) return "";
  return `${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hours)}:${pad2(parts.minutes)}`;
}
