import { finiteNumberOrZero } from "@/components/finite-number";
import { eventLabel } from "./event-legend-data";

/** 事件日志先钳到定点格式可靠范围，避免极大有限时间输出科学计数法。 */
const MAX_EVENT_TIME = 1e15;

/** 单条事件的可读文本；未登记类型保留原始名称，损坏时间按 0 显示。 */
export function eventLogSummary(type: string, time: number): string {
  const safeTime = finiteNumberOrZero(time);
  const displayTime = Math.min(Math.max(safeTime, 0), MAX_EVENT_TIME);
  return `${eventLabel(type) ?? type}@${displayTime.toFixed(1)}s`;
}
