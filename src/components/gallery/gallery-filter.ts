import { pieceSearchIndex, rollLabel } from "@/lib/piece-format";
import type { PieceDef } from "@/core/model/types";
import { normalizeSearchQuery } from "../search-query";

export type GalleryFilter = "all" | PieceDef["category"];

export type GalleryFilterCounts = Record<GalleryFilter, number>;

const PIECE_CATEGORIES = new Set<PieceDef["category"]>(["straight", "corner", "challenge"]);

/** 搜索词切分为多个关键词；空格分隔的詞按「且」匹配，单个词保持原行为。 */
function searchTerms(needle: string): string[] {
  const normalized = normalizeSearchQuery(needle);
  return normalized ? normalized.split(/\s+/) : [];
}

function matchesTerms(indexed: string | undefined, terms: string[]): boolean {
  if (terms.length === 0) return true;
  if (typeof indexed !== "string") return false;
  return terms.every((term) => indexed.includes(term));
}

/** 搜索索引来自持久化/外部数据；非 Map 容器按空索引处理，避免读取 get 时中断整个图鉴。 */
function safeSearchIndex(searchIndex: Map<string, string>): Map<string, string> {
  return searchIndex instanceof Map ? searchIndex : new Map();
}

/** 预生成图鉴搜索文本：名称、id、家族、类别与高度特征中文/英文都可匹配。 */
export function gallerySearchIndex(defs: PieceDef[]): Map<string, string> {
  // 目录来自外部/持久化数据；跳过空项与基本类型，避免读取 id/height 中断整个图鉴。
  const safeDefs = Array.isArray(defs) ? defs.filter((def) => !!def && typeof def === "object") : [];
  const index = pieceSearchIndex(safeDefs);
  // 卡片上的「特征」包含横坡，但通用搜索文本只覆盖高度；把横坡补进索引，
  // 让用户能按界面上实际显示的特征找到零件，同时保留损坏 id 的跳过语义。
  for (const def of safeDefs) {
    const label = rollLabel(def);
    if (!label) continue;
    const text = index.get(def.id);
    if (typeof text === "string") index.set(def.id, `${text} ${label}`.toLocaleLowerCase());
  }
  return index;
}

/** 按类别与搜索词筛选图鉴；空搜索词保留全部类别项。 */
export function filterGalleryDefs(defs: PieceDef[], filter: GalleryFilter, needle: string, searchIndex: Map<string, string>): PieceDef[] {
  const terms = searchTerms(needle);
  const safeDefs = Array.isArray(defs) ? defs : [];
  const safeIndex = safeSearchIndex(searchIndex);
  return safeDefs.filter((def) => {
    // 目录/导入数据可能混入空项或基本类型；跳过坏项，避免读取 id/category 中断整个图鉴列表。
    if (!def || typeof def !== "object") return false;
    // "all" 只展示可识别的真实分类；损坏分类已在计数中忽略，列表也不应出现。
    if (!PIECE_CATEGORIES.has(def.category)) return false;
    if (filter !== "all" && def.category !== filter) return false;
    if (terms.length === 0) return true;
    const indexed = safeIndex.get(def.id);
    return matchesTerms(indexed, terms);
  });
}

/** 按当前搜索词统计各分类可显示的数量，使分类徽标与点击后的结果数一致。 */
export function countGalleryFilters(defs: PieceDef[], needle: string, searchIndex: Map<string, string>): GalleryFilterCounts {
  const counts: GalleryFilterCounts = { all: 0, straight: 0, corner: 0, challenge: 0 };
  const terms = searchTerms(needle);
  const safeDefs = Array.isArray(defs) ? defs : [];
  const safeIndex = safeSearchIndex(searchIndex);
  for (let index = 0; index < safeDefs.length; index++) {
    const def = safeDefs[index]!;
    if (!def || typeof def !== "object") continue;
    const indexed = safeIndex.get(def.id);
    if (!matchesTerms(indexed, terms)) continue;
    // 只统计三个真实分类。"all" 不是零件分类，损坏数据里出现它时旧逻辑会命中 hasOwnProperty，
    // 同时给 counts.all 加两次，使总数虚高；原型链键同样不应计入。
    if (PIECE_CATEGORIES.has(def.category)) {
      counts[def.category]++;
      counts.all++;
    }
  }
  return counts;
}

/** 搜索词变化后保留仍可命中的分类；当前分类无结果时回到全部，避免徽标有数量却显示空列表。 */
export function reconcileGalleryFilter(filter: GalleryFilter, counts: GalleryFilterCounts): GalleryFilter {
  return filter === "all" || counts[filter] > 0 ? filter : "all";
}
