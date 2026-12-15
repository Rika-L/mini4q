import type { SpeedMarker } from "@/state/sim-freebody-store";

/** CSV 单元格转义：含逗号/引号/换行时加引号，并阻止表格软件把首字符当公式。 */
export function escapeCsvCell(value: string): string {
  // 公式防护必须先于加引号：否则 "=cmd,x" 加引号后以 " 开头，绕过检测。
  // 同时跳过前导空白：表格软件会忽略它们再解析公式。
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * 把速度曲线采样导出成 CSV：每行一个采样，携带该点上的事件类型。
 * 非有限采样留空（例如暂停期间的无意义值），事件类型用「|」连接。
 */
export function speedHistoryCsv(samples: number[], markers: SpeedMarker[]): string {
  const eventsByIndex = new Map<number, string[]>();
  for (let index = 0; index < markers.length; index++) {
    const marker = markers[index]!;
    if (!Number.isInteger(marker.index) || marker.index < 0 || marker.index >= samples.length) continue;
    const list = eventsByIndex.get(marker.index);
    if (list) list.push(marker.type);
    else eventsByIndex.set(marker.index, [marker.type]);
  }
  const lines = ["采样序号,车速(km/h),事件"];
  for (let index = 0; index < samples.length; index++) {
    const speed = Number.isFinite(samples[index]) ? samples[index]!.toFixed(2) : "";
    const events = escapeCsvCell(eventsByIndex.get(index)?.join("|") ?? "");
    lines.push(`${index},${speed},${events}`);
  }
  return lines.join("\r\n");
}
