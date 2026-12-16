import type { PieceDef } from "@/core/model/types";
import { categoryLabel, pieceSearchIndex as buildPieceSearchIndex, rollLabel } from "@/lib/piece-format";

/** 零件库分类的固定展示顺序。 */
export const CATEGORY_ORDER: PieceDef["category"][] = ["straight", "corner", "challenge"];

/** 预生成零件搜索文本：名称、id、高度、家族与类别中文/英文都可匹配。 */
export function pieceSearchIndex(catalog: PieceDef[]): Map<string, string> {
  // 目录来自持久化/外部数据；非数组时按空目录处理，避免坏容器导致零件库整体崩溃。
  const safeCatalog = Array.isArray(catalog) ? catalog : [];
  const index = buildPieceSearchIndex(safeCatalog.filter((def) => !!def && typeof def === "object" && typeof def.id === "string" && def.id.length > 0));
  // 零件按钮的提示文案包含横坡，搜索框也应能按这项可见特征过滤。
  // 只补充已有索引项，损坏 id 仍保持原样由分组逻辑跳过。
  for (const def of safeCatalog) {
    if (!def || typeof def !== "object" || typeof def.id !== "string" || def.id.length === 0) continue;
    const label = rollLabel(def);
    if (!label) continue;
    const text = index.get(def.id);
    if (typeof text === "string") index.set(def.id, `${text} ${label}`.toLocaleLowerCase());
  }
  return index;
}

export interface PieceGroup {
  category: PieceDef["category"];
  label: string;
  pieces: PieceDef[];
}

/** 持久化状态或外部导入可能把搜索词写成非字符串；统一按空查询处理，避免 trim 抛错。 */
function normalizeQuery(query: string): string {
  return typeof query === "string" ? query.trim().toLocaleLowerCase() : "";
}

/**
 * 按分类分组平铺完整零件列表；有搜索词时只保留匹配项，类别按固定顺序排列。
 */
export function groupPiecesByCategory(catalog: PieceDef[], query: string, searchIndex: Map<string, string>): PieceGroup[] {
  const normalized = normalizeQuery(query);
  // 目录与搜索索引都来自外部/持久化数据；非 Map/数组时按空集合处理，不让零件库整体崩溃。
  const safeCatalog = Array.isArray(catalog) ? catalog : [];
  const safeIndex = searchIndex instanceof Map ? searchIndex : new Map<string, string>();
  const byCategory = new Map<PieceDef["category"], PieceDef[]>();
  const catalogCount = safeCatalog.length;
  for (let defIndex = 0; defIndex < catalogCount; defIndex++) {
    const def = safeCatalog[defIndex]!;
    // 零件目录/导入数据可能混入空项或基本类型；跳过坏项，避免读取 id/category 中断整个零件库。
    if (!def || typeof def !== "object") continue;
    const indexed = safeIndex.get(def.id);
    if (!normalized || (typeof indexed === "string" && indexed.includes(normalized))) {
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
