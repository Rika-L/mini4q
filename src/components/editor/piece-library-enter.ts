import type { PieceGroup } from "./piece-library-filter";
import type { PieceDef } from "@/core/model/types";

/**
 * 零件库搜索框回车添加的目标：只在搜索唯一命中一个零件时返回它。
 * 多命中时静默不添加，避免把用户当前看不到的某一项悄悄接到赛道末尾。
 */
export function uniquePieceMatch(groups: PieceGroup[]): PieceDef | null {
  if (!Array.isArray(groups)) return null;
  let match: PieceDef | null = null;
  for (const group of groups) {
    if (!group || !Array.isArray(group.pieces)) continue;
    for (const def of group.pieces) {
      if (!def || typeof def !== "object" || typeof def.id !== "string") continue;
      if (match) return null;
      match = def;
    }
  }
  return match;
}
