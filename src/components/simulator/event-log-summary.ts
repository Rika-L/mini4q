import { finiteNumberOrZero } from "@/components/finite-number";
import { eventLabel } from "./event-legend-data";

/** 事件日志先钳到定点格式可靠范围，避免极大有限时间输出科学计数法。 */
const MAX_EVENT_TIME = 1e15;

/** 单条事件的可读文本；未登记类型保留原始名称，损坏时间按 0 显示。 */
export function eventLogSummary(type: string, time: number): string {
  const safeTime = finiteNumberOrZero(time);
  const displayTime = Math.min(Math.max(safeTime, 0), MAX_EVENT_TIME);
  // 事件类型来自仿真事件/历史数据；非字符串插值会打印 "undefined"/"NaN"，
  // 换行/控制字符则会撑坏日志行。未登记类型仍用原始名称，但先做单行清洗与限长。
  const rawType = typeof type === "string" ? type : "";
  const safeType = rawType.replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, 40) || "未知事件";
  return `${eventLabel(safeType) ?? safeType}@${displayTime.toFixed(1)}s`;
}
