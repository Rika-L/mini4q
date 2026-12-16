import { formatTurnAngle } from "./turn-display";

/** 转角输入框与详情行共用归一化口径，避免历史多圈角度显示成 360/450。 */
export function formatTurnInput(turn: number): string {
  return String(Math.round(formatTurnAngle(turn)));
}
