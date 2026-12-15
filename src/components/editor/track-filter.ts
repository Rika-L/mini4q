import type { SavedTrackMeta } from "@/storage/repository";

/** 搜索文本包含名称与本地化的更新时间，便于按日期找旧赛道。 */
function searchText(item: SavedTrackMeta): string {
  const date = new Date(item.updatedAt);
  if (Number.isNaN(date.getTime())) return `${item.name} ${item.updatedAt}`.toLocaleLowerCase();
  // 列表里显示的是本地时间（formatDateTime），搜索必须按同一口径：
  // toISOString() 是 UTC，本地零点后保存的赛道会被算成前一天而搜不到。
  const pad = (value: number) => String(value).padStart(2, "0");
  const localDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const slashDate = localDate.replaceAll("-", "/");
  const shortDate = `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${item.name} ${localDate} ${slashDate} ${shortDate} ${time} ${item.updatedAt}`.toLocaleLowerCase();
}

/** 按名称或保存日期筛选已保存赛道；空查询返回全部，大小写/空格不敏感。 */
export function filterSavedTracks(items: SavedTrackMeta[], query: string): SavedTrackMeta[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((item) => searchText(item).includes(normalized));
}
