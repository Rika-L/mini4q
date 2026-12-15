import type { TrackStats } from "@/core/geom";
import { sanitizeTrackName } from "@/lib/file-name";

/** 生成导出图片底部的赛道说明；名称按单行清洗，非法尺寸回退为 0，避免导出图上出现 NaN。 */
export function imageCaption(name: string, stats: Pick<TrackStats, "pieceCount" | "totalLength" | "footprint">): string {
  const safe = (value: number) => Number.isFinite(value) && value > 0 ? value : 0;
  const length = safe(stats.totalLength);
  const width = safe(stats.footprint.w);
  const height = safe(stats.footprint.h);
  const pieceCount = Number.isFinite(stats.pieceCount) ? Math.max(0, Math.round(stats.pieceCount)) : 0;
  const safeName = sanitizeTrackName(name) || "未命名赛道";
  return `${safeName} · ${pieceCount} 个模块 · 总长 ${length.toFixed(2)} m · 场地 ${(width / 100).toFixed(2)} × ${(height / 100).toFixed(2)} m`;
}
