import { sanitizeTrackName } from "@/lib/file-name";

/** 与保存校验共用的赛道名展示口径；损坏或空名称显示占位文案。 */
export function trackNameDisplay(name: string): string {
  return sanitizeTrackName(name) || "未命名赛道";
}
