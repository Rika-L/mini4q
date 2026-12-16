import { normalizeAngle } from "@/core/geom/math";

/**
 * 信息卡与工具栏显示入口转角时与 store 的归一化口径保持一致。
 * 持久化或外部导入可能残留 360/720 等非规范角度，直接展示会误导用户。
 */
export function formatTurnAngle(turn: number): number {
  return normalizeAngle(turn);
}
