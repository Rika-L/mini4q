import type { SpeedMarker } from "@/state/sim-freebody-store";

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
