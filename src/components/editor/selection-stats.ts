import type { TrackLayout } from "@/core/geom";
import { categoryLabel } from "@/lib/piece-format";

export interface SelectionStats {
  categories: Map<string, number>;
  challenges: number;
  maxHeight: number;
  totalLap: number;
}

/** 多模块选区的统计：跳过非有限圈长/高度，避免导出说明出现 NaN 文案。 */
export function computeSelectionStats(layout: TrackLayout, indices: readonly number[]): SelectionStats {
  const categories = new Map<string, number>();
  let challenges = 0;
  let maxHeight = 0;
  let totalLap = 0;
  for (const index of indices) {
    const piece = layout.pieces[index];
    if (!piece?.def) continue;
    const category = categoryLabel(piece.def.category);
    categories.set(category, (categories.get(category) ?? 0) + 1);
    if (piece.def.challenge) challenges++;
    if (Number.isFinite(piece.def.lapLength) && piece.def.lapLength > 0) totalLap += piece.def.lapLength;
    if (Number.isFinite(piece.entry.z) && piece.entry.z > maxHeight) maxHeight = piece.entry.z;
    for (const sample of piece.samples.centerline) {
      if (Number.isFinite(sample.z) && sample.z > maxHeight) maxHeight = sample.z;
    }
  }
  return { categories, challenges, maxHeight, totalLap };
}
