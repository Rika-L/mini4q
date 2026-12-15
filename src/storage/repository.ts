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
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  // 超大数值直接呈现科学计数法会挤占界面，按 PB/EB 继续分档并在极端值处封顶。
  const terabyte = 1024 ** 4;
  const petabyte = 1024 ** 5;
  const exabyte = 1024 ** 6;
  if (bytes < terabyte) return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (bytes < petabyte) return `${(bytes / terabyte).toFixed(1)} TB`;
  if (bytes < exabyte) return `${(bytes / petabyte).toFixed(1)} PB`;
  // 超过 Number.MAX_SAFE_INTEGER 后除以 exabyte 仍可能得到科学计数法，统一封顶为 1e6 EB。
  return `${Number.isFinite(bytes / exabyte) ? Math.min(bytes / exabyte, 1e6).toFixed(1) : "0.0"} EB`;
}

export function sortByNewest(items: SavedTrackMeta[]): SavedTrackMeta[] {
  // 时间相等时必须返回 0：Array.prototype.sort 自 ES2019 起保证稳定，
  // 返回 -1 会把同一时间戳的赛道反序，导致列表在每次读取时顺序跳变。
  // 条目可能来自损坏的 IndexedDB / 导入数据；读取 null 条目的 updatedAt 会抛
  // TypeError 中断整个赛道列表，先过滤掉非对象项再解析时间。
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
