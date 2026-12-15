import type { SavedTrackMeta } from "@/storage/repository";

/** 搜索文本包含名称与本地化的更新时间，便于按日期找旧赛道。 */
function searchText(item: SavedTrackMeta): string {
  const date = new Date(item.updatedAt);
  const iso = Number.isNaN(date.getTime())
    ? item.updatedAt
    : date.toISOString();
  const slash = iso.replaceAll("-", "/");
  const short = slash.slice(5, 16);
  return `${item.name} ${iso} ${slash} ${short}`.toLocaleLowerCase();
}

/** 按名称或保存日期筛选已保存赛道；空查询返回全部，大小写/空格不敏感。 */
export function filterSavedTracks(items: SavedTrackMeta[], query: string): SavedTrackMeta[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((item) => searchText(item).includes(normalized));
}
