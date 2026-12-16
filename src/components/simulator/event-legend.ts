import type { VehicleEvent } from "@/sim3d/freebody-types";
import { EVENT_LEGEND, eventColor, eventLabel } from "./event-legend-data";
import { eventLogSummary } from "./event-log-summary";

export { EVENT_LEGEND, eventColor, eventLabel };

/**
 * 事件日志的可读文本：事件来自持久化/模拟状态，数组里可能混入空项或字段坏掉的对象。
 * 跳过无效项并对非法时间回退到 0，避免单个坏事件让整块控制面板渲染失败。
 */
export function formatRecentEvents(events: VehicleEvent[], limit = 3): string[] {
  // 持久化状态可能被旧版本或外部数据写坏：容器本身不是数组时直接忽略，
  // 否则 events.length / events[index] 会让整块控制面板渲染失败。
  if (!Array.isArray(events)) return [];
  // +Infinity 表示不截断（显示所有事件）；NaN、负数与 0 仍按不显示处理。
  const safeLimit = limit === Number.POSITIVE_INFINITY
    ? events.length
    : Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  const result: string[] = [];
  for (let index = events.length - 1; index >= 0 && result.length < safeLimit; index--) {
    const event = events[index];
    if (!event || typeof event !== "object" || typeof event.type !== "string") continue;
    result.push(eventLogSummary(event.type, event.t));
  }
  return result;
}
