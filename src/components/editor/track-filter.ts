import type { SavedTrackMeta } from "@/storage/repository";
import { formatDateTime, localDateTimeParts, pad2 } from "@/lib/file-name";
import { normalizeSearchQuery } from "../search-query";

/** 搜索文本包含名称与本地化的更新时间，便于按日期找旧赛道。 */
function searchText(item: SavedTrackMeta): string {
  // 存储层可能残留 null/undefined 或基本类型项；先判定对象再读字段，
  // 否则单个坏记录会让整个列表搜索抛错。
  if (!item || typeof item !== "object") return "";
  // 本地数据库可能残留旧版本或损坏的记录，字段类型不一定仍是声明的 string；
  // 搜索时统一按字符串读取，避免模板拼接对 null/undefined 抛错而让整个列表崩溃。
  const name = typeof item.name === "string" ? item.name : "";
  const updatedAt = typeof item.updatedAt === "string" ? item.updatedAt : "";
  const parts = localDateTimeParts(updatedAt);
  if (!parts) return `${name} ${updatedAt}`.toLocaleLowerCase();
  // 列表里显示的是本地时间（formatDateTime），搜索必须按同一口径：
  // toISOString() 是 UTC，本地零点后保存的赛道会被算成前一天而搜不到。
  const localDate = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  const slashDate = localDate.replaceAll("-", "/");
  const shortDate = `${pad2(parts.month)}/${pad2(parts.day)}`;
  const time = `${pad2(parts.hours)}:${pad2(parts.minutes)}`;
  // 列表显示的是 formatDateTime（如 01-04 00:30）；把完整显示串一并纳入索引，
  // 让用户可以直接搜索列表中肉眼看到的时间，而不必猜内部使用的分隔符。
  const displayDateTime = formatDateTime(updatedAt);
  return `${name} ${localDate} ${slashDate} ${shortDate} ${displayDateTime} ${time} ${updatedAt}`.toLocaleLowerCase();
}

/** 按名称或保存日期筛选已保存赛道；空查询返回全部，大小写/空格不敏感。 */
export function filterSavedTracks(items: SavedTrackMeta[], query: string): SavedTrackMeta[] {
  // 列表/查询来自持久化状态或外部输入；非数组列表按空结果、非字符串查询按空查询处理，
  // 避免读取 trim/filter/every 时抛 TypeError 让整个已保存赛道面板崩溃。
  const safeItems = Array.isArray(items) ? items : [];
  const normalized = normalizeSearchQuery(query);
  // 空查询也要剔除损坏项：列表会直接渲染返回的数组，null/基本类型项会让后续读取字段抛错。
  if (!normalized) return safeItems.every((item) => !!item && typeof item === "object") ? safeItems : safeItems.filter((item) => !!item && typeof item === "object");
  return safeItems.filter((item) => !!item && searchText(item).includes(normalized));
}
