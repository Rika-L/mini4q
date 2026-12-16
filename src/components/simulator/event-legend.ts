import type { SpeedMarker } from "@/state/sim-freebody-store";
import type { VehicleEvent } from "@/sim3d/freebody-types";
import { finiteNumberOrZero } from "@/components/finite-number";

/** toFixed 对 |value| >= 1e21 返回科学计数法；事件日志先钳到定点格式可靠范围。 */
const MAX_EVENT_TIME = 1e15;

function formatEventTime(time: number): string {
  return Math.min(Math.max(time, 0), MAX_EVENT_TIME).toFixed(1);
}

/** 速度曲线事件标记的图例：颜色、中文标签与展示顺序共用一份定义。 */
export const EVENT_LEGEND: Array<{ type: SpeedMarker["type"]; label: string; color: string }> = [
  { type: "wall", label: "蹭墙", color: "#2563eb" },
  { type: "offtrack", label: "飞出", color: "#dc2626" },
  { type: "airborne", label: "腾空", color: "#d97706" },
  { type: "landing", label: "落地", color: "#059669" },
];

/** 事件类型 → 标记颜色；未登记的类型返回 undefined（不绘制）。 */
export function eventColor(type: string): string | undefined {
  return EVENT_LEGEND.find((item) => item.type === type)?.color;
}

/** 事件类型 → 中文标签，供事件日志与无障碍文本共用。 */
export function eventLabel(type: string): string | undefined {
  return EVENT_LEGEND.find((item) => item.type === type)?.label;
}

/**
 * 事件日志的可读文本：事件来自持久化/模拟状态，数组里可能混入空项或字段坏掉的对象。
 * 跳过无效项并对非法时间回退到 0，避免单个坏事件让整块控制面板渲染失败。
 */
export function formatRecentEvents(events: VehicleEvent[], limit = 3): string[] {
  // 持久化状态可能被旧版本或外部数据写坏：容器本身不是数组时直接忽略，
  // 否则 events.length / events[index] 会让整块控制面板渲染失败。
  if (!Array.isArray(events)) return [];
  // +Infinity 表示不截断（显示全部事件）；NaN、负数与 0 仍按不显示处理。
  const safeLimit = limit === Number.POSITIVE_INFINITY
    ? events.length
    : Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  const result: string[] = [];
  for (let index = events.length - 1; index >= 0 && result.length < safeLimit; index--) {
    const event = events[index];
    if (!event || typeof event !== "object" || typeof event.type !== "string") continue;
    const time = finiteNumberOrZero(event.t);
    result.push(`${eventLabel(event.type) ?? event.type}@${formatEventTime(time)}s`);
  }
  return result;
}
