import type { SavedTrackMeta } from "@/storage/repository";

/**
 * 搜索已保存赛道时按回车载入的唯一候选。
 * 只有查询非空且恰好命中一条时返回它；多命中不猜测，避免载入用户没看到的那条。
 */
export function quickLoadTrack(items: SavedTrackMeta[], query: string): SavedTrackMeta | null {
  if (!query || !query.trim() || !Array.isArray(items)) return null;
  if (items.length !== 1) return null;
  const item = items[0];
  if (!item || typeof item !== "object" || typeof item.id !== "string") return null;
  return item;
}
