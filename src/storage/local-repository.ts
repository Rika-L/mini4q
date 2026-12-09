import Dexie, { type EntityTable } from "dexie";
import type { Track } from "@/core/model/types";
import { MemoryTrackRepository } from "./memory-repository";
import { sortByNewest, type SavedTrackMeta, type TrackRepository } from "./repository";

/**
 * 浏览器本地实现：IndexedDB（通过 Dexie）。
 * - tracks 表：已保存的赛道
 * - drafts 表：只有一条记录，保存正在编辑的草稿
 * 浏览器没有 IndexedDB（如隐私模式的部分实现）时退回内存实现。
 */

interface TrackRecord {
  id: string;
  name: string;
  updatedAt: string;
  thumbnail?: string;
  track: Track;
}

class TrackDatabase extends Dexie {
  tracks!: EntityTable<TrackRecord, "id">;
  drafts!: EntityTable<{ id: "draft"; track: Track }, "id">;

  constructor() {
    super("mini4qu");
    this.version(1).stores({
      tracks: "id, updatedAt",
      drafts: "id",
    });
  }
}

export class LocalTrackRepository implements TrackRepository {
  private readonly db: TrackDatabase | null;

  constructor() {
    this.db = typeof indexedDB === "undefined" ? null : new TrackDatabase();
  }

  async list(): Promise<SavedTrackMeta[]> {
    if (!this.db) return [];
    const rows = await this.db.tracks.toArray();
    return sortByNewest(rows.map(({ id, name, updatedAt, thumbnail }) => ({ id, name, updatedAt, thumbnail })));
  }

  async get(id: string): Promise<Track | undefined> {
    return (await this.db?.tracks.get(id))?.track;
  }

  async save(track: Track, thumbnail?: string): Promise<void> {
    // 未提供缩略图时保留原值：重命名等场景只改赛道内容，不应清空已有缩略图
    const previous = thumbnail === undefined ? (await this.db?.tracks.get(track.id))?.thumbnail : undefined;
    await this.db?.tracks.put({ id: track.id, name: track.name, updatedAt: track.updatedAt, thumbnail: thumbnail ?? previous, track });
  }

  async remove(id: string): Promise<void> {
    await this.db?.tracks.delete(id);
  }

  async getDraft(): Promise<Track | undefined> {
    return (await this.db?.drafts.get("draft"))?.track;
  }

  async saveDraft(track: Track): Promise<void> {
    await this.db?.drafts.put({ id: "draft", track });
  }

  async clearDraft(): Promise<void> {
    await this.db?.drafts.delete("draft");
  }
}

let cached: TrackRepository | undefined;

/** 当前环境使用的存储：浏览器用 IndexedDB，其余情况用内存 */
export function getRepository(): TrackRepository {
  if (!cached) {
    cached = typeof window === "undefined" ? new MemoryTrackRepository() : new LocalTrackRepository();
  }
  return cached;
}

/** 测试或切换存储时替换当前实现 */
export function setRepository(repository: TrackRepository | undefined) {
  cached = repository;
}
