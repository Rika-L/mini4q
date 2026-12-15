import type { PieceLayout, TrackLayout } from "@/core/geom";
import { categoryLabel } from "@/lib/piece-format";

export interface SelectionStats {
  categories: Map<string, number>;
  challenges: number;
  maxHeight: number;
  totalLap: number;
}

/** Math.round 对 |value| >= 1e21 返回科学计数法；文案先钳到定点格式可靠范围。 */
const MAX_HEIGHT_TEXT_VALUE = 1e15;

/** 取模块入口与中心线采样的最高有限高度；非有限采样不应污染高度文案/配色。 */
export function pieceMaxHeight(piece: Pick<PieceLayout, "entry" | "samples">): number {
  // 选区卡片会在渲染期对损坏的布局模块取高度；入口/采样容器可能来自旧版或外部导入数据。
  // 缺失或类型错误时按地面 0 处理，单项异常不能让整块选区卡片渲染失败。
  const entryZ = piece?.entry?.z;
  let max = Number.isFinite(entryZ) ? entryZ : 0;
  const centerline = piece?.samples?.centerline;
  if (!Array.isArray(centerline)) return max;
  for (const sample of centerline) {
    const z = sample?.z;
    if (Number.isFinite(z) && z > max) max = z;
  }
  return max;
}

/** 高度文案用的整数毫米值；非有限值按地面 0 处理，避免出现「NaN mm」。 */
export function formatHeightMm(z: number): number {
  if (!Number.isFinite(z)) return 0;
  return Math.round(Math.min(Math.max(z, -MAX_HEIGHT_TEXT_VALUE), MAX_HEIGHT_TEXT_VALUE));
}

/** 圈长文案：非正/非有限值回退占位符；极大有限值钳到定点可靠范围，避免出现 NaN/Infinity/科学计数法。 */
export function formatLapLength(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  return Math.min(value, 1e15).toFixed(2);
}

/** 多选统计里的圈长合计复用统一文案，避免极大累计值用 toFixed 输出科学计数法。 */
export function formatSelectionTotalLap(value: number): string {
  return formatLapLength(value);
}

/** 多模块选区的统计：跳过非有限圈长/高度，避免导出说明出现 NaN 文案。 */
export function computeSelectionStats(layout: TrackLayout, indices: readonly number[]): SelectionStats {
  const categories = new Map<string, number>();
  let challenges = 0;
  let maxHeight = 0;
  let totalLap = 0;
  // 选区与布局来自编辑器状态和持久化数据；损坏的容器不能让渲染期的统计抛 TypeError。
  if (!Array.isArray(indices)) return { categories, challenges, maxHeight, totalLap };
  const pieces = layout && Array.isArray(layout.pieces) ? layout.pieces : null;
  if (!pieces) return { categories, challenges, maxHeight, totalLap };
  for (const index of indices) {
    const piece = pieces[index];
    if (!piece?.def) continue;
    const category = categoryLabel(piece.def.category);
    categories.set(category, (categories.get(category) ?? 0) + 1);
    if (piece.def.challenge) challenges++;
    if (Number.isFinite(piece.def.lapLength) && piece.def.lapLength > 0) {
      const nextTotal = totalLap + piece.def.lapLength;
      // 单项有限也可能在累加时溢出；保持统计值有限，避免文案出现 Infinity。
      totalLap = Number.isFinite(nextTotal) ? nextTotal : Number.MAX_VALUE;
    }
    maxHeight = Math.max(maxHeight, pieceMaxHeight(piece));
  }
  return { categories, challenges, maxHeight, totalLap };
}
