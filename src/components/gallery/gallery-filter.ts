import { categoryLabel, heightLabel, toneLabel } from "@/lib/piece-format";
import type { PieceDef } from "@/core/model/types";

export type GalleryFilter = "all" | PieceDef["category"];

/** 预生成图鉴搜索文本：名称、id、家族、类别与高度特征中文/英文都可匹配。 */
export function gallerySearchIndex(defs: PieceDef[]): Map<string, string> {
  return new Map(defs.map((def) => [
    def.id,
    `${def.name} ${def.id} ${toneLabel(def.tone)} ${categoryLabel(def.category)} ${def.category} ${heightLabel(def)}`.toLocaleLowerCase(),
  ]));
}

/** 按类别与搜索词筛选图鉴；空搜索词保留全部类别项。 */
export function filterGalleryDefs(defs: PieceDef[], filter: GalleryFilter, needle: string, searchIndex: Map<string, string>): PieceDef[] {
  const normalized = needle.trim().toLocaleLowerCase();
  return defs.filter((def) => {
    if (filter !== "all" && def.category !== filter) return false;
    if (!normalized) return true;
    return (searchIndex.get(def.id) ?? "").includes(normalized);
  });
}
