import type { TrackStats } from "@/core/geom";

/** 生成导出图片底部的赛道说明；非法尺寸回退为 0，避免导出图上出现 NaN。 */
export function imageCaption(name: string, stats: Pick<TrackStats, "pieceCount" | "totalLength" | "footprint">): string {
  const length = Number.isFinite(stats.totalLength) ? stats.totalLength : 0;
  const width = Number.isFinite(stats.footprint.w) ? stats.footprint.w : 0;
  const height = Number.isFinite(stats.footprint.h) ? stats.footprint.h : 0;
  const pieceCount = Number.isFinite(stats.pieceCount) ? Math.max(0, Math.round(stats.pieceCount)) : 0;
  return `${name} · ${pieceCount} 个模块 · 总长 ${length.toFixed(2)} m · 场地 ${(width / 100).toFixed(2)} × ${(height / 100).toFixed(2)} m`;
}
