import type { SavedTrackMeta } from "@/storage/repository";

/** 按名称筛选已保存赛道；空查询返回全部，大小写/空格不敏感。 */
export function filterSavedTracks(items: SavedTrackMeta[], query: string): SavedTrackMeta[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((item) => item.name.toLocaleLowerCase().includes(normalized));
}
