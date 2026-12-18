import type { Track } from "@/core/model/types";

/**
 * 赛道存储接口。本期实现为浏览器本地（IndexedDB），后续换成后端时上层代码不用改。
 */

export interface SavedTrackMeta {
  id: string;
  name: string;
  updatedAt: string;
  /** PNG 缩略图的 data URL */
  thumbnail?: string;
}

export interface TrackRepository {
  /** 所有已保存赛道的概要，按更新时间从新到旧 */
  list(): Promise<SavedTrackMeta[]>;
  get(id: string): Promise<Track | undefined>;
  /** 保存或覆盖（按 track.id） */
  save(track: Track, thumbnail?: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** 上次编辑到的草稿 */
  getDraft(): Promise<Track | undefined>;
  saveDraft(track: Track): Promise<void>;
  clearDraft(): Promise<void>;
}

/** 把字节单位的文件大小等数字格式化为简短的文本 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB", "EB"];
  // 按一位小数四舍五入后的值选单位：1048575 B 会先舍入成 1024.0 KB，
  // 此时提升为 1.0 MB，避免界面出现「1024.0 KB」这类进位边界文案。
  let unit = 0;
  let scaled = bytes;
  while (unit < units.length - 1) {
    // 当前单位按一位小数显示是否已到 1024：是则升一级，否则停在当前单位。
    if (Number(scaled.toFixed(1)) < 1024) break;
    scaled /= 1024;
    unit++;
  }
  if (unit === 0) return `${Math.round(scaled)} B`;
  // 超过 Number.MAX_SAFE_INTEGER 后除以 exabyte 仍可能出现科学计数法，统一封顶为 1e6 EB。
  const value = Number.isFinite(scaled) ? Math.min(scaled, 1e6) : 0;
  return `${value.toFixed(1)} ${units[unit]}`;
}

export function sortByNewest(items: SavedTrackMeta[]): SavedTrackMeta[] {
  // 时间相等时必须返回 0：Array.prototype.sort 自 ES2019 起保证稳定，
  // 返回 -1 会把同一时间戳的赛道反序，导致列表在每次读取时顺序跳变。
  // 条目可能来自损坏的 IndexedDB / 导入数据；读取 null 条目的 updatedAt 会抛
  // TypeError 中断整个赛道列表，先过滤掉非对象项再解析时间。
  // 列表容器本身也可能来自损坏的持久化数据；非数组时 .filter 会抛 TypeError，
  // 与单条坏记录的口径一致：没有可用列表就返回空数组。
  if (!Array.isArray(items)) return [];
  const valid = items.filter((item): item is SavedTrackMeta => !!item && typeof item === "object");
  const timestamps = new Map(valid.map((item) => [item, Date.parse(item.updatedAt)]));
  return [...valid].sort((a, b) => {
    const left = timestamps.get(a)!;
    const right = timestamps.get(b)!;
    const aValid = Number.isFinite(left);
    const bValid = Number.isFinite(right);
    if (aValid !== bValid) return aValid ? -1 : 1;
    return right - left;
  });
}
