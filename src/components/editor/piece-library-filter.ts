import type { PieceDef } from "@/core/model/types";
import { categoryLabel, heightLabel, toneLabel } from "@/lib/piece-format";

/** 零件库分类的固定展示顺序。 */
export const CATEGORY_ORDER: PieceDef["category"][] = ["straight", "corner", "challenge"];

/** 预生成零件搜索文本：名称、id、高度、家族与类别中文/英文都可匹配。 */
export function pieceSearchIndex(catalog: PieceDef[]): Map<string, string> {
  return new Map(catalog.map((def) => [
    def.id,
    `${def.name} ${def.id} ${heightLabel(def)} ${toneLabel(def.tone)} ${categoryLabel(def.category)} ${def.category}`.toLocaleLowerCase(),
  ]));
}

export interface PieceGroup {
  category: PieceDef["category"];
  label: string;
  pieces: PieceDef[];
}

/**
 * 按分类分组平铺完整零件列表；有搜索词时只保留匹配项，类别按固定顺序排列。
 */
export function groupPiecesByCategory(catalog: PieceDef[], query: string, searchIndex: Map<string, string>): PieceGroup[] {
  const normalized = query.trim().toLocaleLowerCase();
  const byCategory = new Map<PieceDef["category"], PieceDef[]>();
  const catalogCount = catalog.length;
  for (let defIndex = 0; defIndex < catalogCount; defIndex++) {
    const def = catalog[defIndex]!;
    if (!normalized || (searchIndex.get(def.id) ?? "").includes(normalized)) {
      let bucket = byCategory.get(def.category);
      if (!bucket) byCategory.set(def.category, (bucket = []));
      bucket.push(def);
    }
  }
  const result: PieceGroup[] = [];
  for (let categoryIndex = 0; categoryIndex < CATEGORY_ORDER.length; categoryIndex++) {
    const category = CATEGORY_ORDER[categoryIndex]!;
    const pieces = byCategory.get(category);
    if (pieces?.length) result.push({ category, label: categoryLabel(category), pieces });
  }
  return result;
}
