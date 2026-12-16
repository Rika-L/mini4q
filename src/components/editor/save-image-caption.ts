import type { TrackStats } from "@/core/geom";
import { sanitizeTrackName } from "@/lib/file-name";

/** Number#toFixed 对 |value| ≥ 1e21 会返回科学计数法；图注需要固定两位小数，先把展示值限制在可靠范围内。 */
const MAX_DISPLAY_VALUE = 1e15;

/** 生成导出图片底部的赛道说明；名称按单行清洗，非法尺寸回退为 0，避免导出图上出现 NaN。 */
export function imageCaption(name: string, stats: Pick<TrackStats, "pieceCount" | "totalLength" | "footprint">): string {
  const safe = (value: number | undefined): number => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
    return Math.min(value, MAX_DISPLAY_VALUE);
  };
  // 统计容器可能来自损坏的导入/持久化赛道；读取空对象的 totalLength 会抛 TypeError 中断图片导出。
  const safeStats = stats && typeof stats === "object" ? stats : undefined;
  const length = safe(safeStats?.totalLength);
  // 场地包围盒可能来自导入/持久化数据；容器损坏时按 0 处理，避免整张图片导出失败。
  const footprint = safeStats?.footprint;
  const width = safe(footprint?.w);
  const height = safe(footprint?.h);
  const rawPieceCount = safeStats?.pieceCount;
  const negativePieceCount = typeof rawPieceCount === "number" && Number.isFinite(rawPieceCount) && rawPieceCount < 0;
  const pieceCount = typeof rawPieceCount === "number" && Number.isFinite(rawPieceCount) ? Math.min(MAX_DISPLAY_VALUE, Math.max(0, Math.round(rawPieceCount))) : 0;
  const pieceCountText = negativePieceCount ? "—" : String(pieceCount);
  const safeName = sanitizeTrackName(name) || "未命名赛道";
  return `${safeName} · ${pieceCountText} 个模块 · 总长 ${length.toFixed(2)} m · 场地 ${(width / 100).toFixed(2)} × ${(height / 100).toFixed(2)} m`;
}
