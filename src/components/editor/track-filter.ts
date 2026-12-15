import type { SavedTrackMeta } from "@/storage/repository";
import { localDateTimeParts, pad2 } from "@/lib/file-name";

/** 搜索文本包含名称与本地化的更新时间，便于按日期找旧赛道。 */
function searchText(item: SavedTrackMeta): string {
  const parts = localDateTimeParts(item.updatedAt);
  if (!parts) return `${item.name} ${item.updatedAt}`.toLocaleLowerCase();
  // 列表里显示的是本地时间（formatDateTime），搜索必须按同一口径：
  // toISOString() 是 UTC，本地零点后保存的赛道会被算成前一天而搜不到。
  const localDate = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  const slashDate = localDate.replaceAll("-", "/");
  const shortDate = `${pad2(parts.month)}/${pad2(parts.day)}`;
  const time = `${pad2(parts.hours)}:${pad2(parts.minutes)}`;
  return `${item.name} ${localDate} ${slashDate} ${shortDate} ${time} ${item.updatedAt}`.toLocaleLowerCase();
}

/** 按名称或保存日期筛选已保存赛道；空查询返回全部，大小写/空格不敏感。 */
export function filterSavedTracks(items: SavedTrackMeta[], query: string): SavedTrackMeta[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((item) => searchText(item).includes(normalized));
}
