/**
 * Windows 保留的设备名：即使带扩展名（CON.txt）也不能用作文件名，
 * 否则浏览器下载会被系统拒绝或写到虚拟设备上。大小写不敏感。
 */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/** 从文件名里去掉操作系统不允许的字符，并避开 Windows 保留设备名 */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim();
  if (!cleaned) return "赛道";
  // 保留名前面加下划线，既不改变可读性也不会触发系统保留字解析
  return WINDOWS_RESERVED.test(cleaned) ? `_${cleaned}` : cleaned;
}

/** 日期时间的简短显示，如「12-08 18:30」 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
