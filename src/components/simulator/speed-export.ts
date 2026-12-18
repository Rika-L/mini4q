import type { SpeedMarker } from "@/state/sim-freebody-store";
import { safeFileName } from "@/lib/file-name";
import { formatSample } from "./sample-format";

/** 速度曲线导出文件名：带赛道名以避免多条赛道互相覆盖，统一走文件名安全清理。 */
export function speedCsvFileName(trackName: string): string {
  // 赛道名来自持久化/外部输入；非字符串会让 safeFileName 的 replace 抛 TypeError 中断导出。
  const safe = safeFileName(typeof trackName === "string" ? trackName : "");
  return `${safe} · 速度曲线.csv`;
}

/** CSV 单元格转义：含逗号/引号/换行时加引号，并阻止表格软件把首字符当公式。 */
export function escapeCsvCell(value: string): string {
  // 单元格文本可能来自持久化/外部数据；非字符串会让正则测试强制转换对象并触发
  // 恶意 toString，null/undefined 还会写成 "null"/"undefined"。统一按空单元格处理。
  if (typeof value !== "string") return "";
  // 公式防护必须先于加引号：否则 "=cmd,x" 加引号后以 " 开头，绕过检测。
  // 同时跳过前导空白、控制字符与 Unicode 格式字符（零宽空格、BOM、双向控制符等）：
  // 表格软件会忽略它们再解析公式，不能让 NUL/控制字符这类前缀绕过防护。
  const safe = /^[\s\p{Cc}\p{Cf}]*[=+\-@]/u.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * 把速度曲线采样导出成 CSV：每行一个采样，携带该点上的事件类型。
 * 非有限采样留空（例如暂停期间的无意义值），事件类型用「|」连接。
 */
export function speedHistoryCsv(samples: number[], markers: SpeedMarker[]): string {
  // 持久化状态可能被写坏：任一容器不是数组时都不应让整次导出抛错。
  if (!Array.isArray(samples)) return "采样序号,车速(km/h),事件";
  if (!Array.isArray(markers)) markers = [];
  const eventsByIndex = new Map<number, string[]>();
  for (let index = 0; index < markers.length; index++) {
    const marker = markers[index]!;
    // 标记来自持久化/导入数据，数组里可能混入 null/undefined；跳过而不是让整张 CSV 导出失败。
    if (marker === null || typeof marker !== "object") continue;
    if (!Number.isInteger(marker.index) || marker.index < 0 || marker.index >= samples.length) continue;
    // 事件类型来自持久化数据，可能是非字符串或含连接符；归一化后再 join。
    if (typeof marker.type !== "string") continue;
    const type = marker.type.replace(/\|/g, "/");
    const list = eventsByIndex.get(marker.index);
    if (list) list.push(type);
    else eventsByIndex.set(marker.index, [type]);
  }
  const lines = ["采样序号,车速(km/h),事件"];
  for (let index = 0; index < samples.length; index++) {
    const rawSpeed = samples[index]!;
    const speed = typeof rawSpeed === "number" && Number.isFinite(rawSpeed) && rawSpeed > 0 ? formatSample(rawSpeed, 2) : "";
    const events = escapeCsvCell(eventsByIndex.get(index)?.join("|") ?? "");
    lines.push(`${index},${speed},${events}`);
  }
  return lines.join("\r\n");
}
