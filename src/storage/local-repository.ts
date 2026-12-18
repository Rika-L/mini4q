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

/** 从存储行提取列表摘要；跳过损坏/缺字段的行，不让一条坏记录击垮整个赛道列表。 */
export function toTrackMeta(rows: readonly unknown[]): SavedTrackMeta[] {
  const result: SavedTrackMeta[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const { id, name, updatedAt, thumbnail } = row as Partial<TrackRecord>;
    if (typeof id !== "string" || typeof name !== "string" || typeof updatedAt !== "string") continue;
    result.push(typeof thumbnail === "string" ? { id, name, updatedAt, thumbnail } : { id, name, updatedAt });
  }
  return result;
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

  /** 没有 IndexedDB 时必须抛错；若用可选链静默成功，调用方会误报“已保存”然后丢数据 */
  private requireDb(): TrackDatabase {
    if (!this.db) throw new Error("IndexedDB 不可用，无法访问本地赛道");
    return this.db;
  }

  async list(): Promise<SavedTrackMeta[]> {
    const rows = await this.requireDb().tracks.toArray();
    return sortByNewest(toTrackMeta(rows));
  }

  async get(id: string): Promise<Track | undefined> {
    return (await this.requireDb().tracks.get(id))?.track;
  }

  async save(track: Track, thumbnail?: string): Promise<void> {
    const db = this.requireDb();
    // 未提供缩略图时保留原值：重命名等场景只改赛道内容，不应清空已有缩略图
    const previous = thumbnail === undefined ? (await db.tracks.get(track.id))?.thumbnail : undefined;
    await db.tracks.put({ id: track.id, name: track.name, updatedAt: track.updatedAt, thumbnail: thumbnail ?? previous, track });
  }

  async remove(id: string): Promise<void> {
    await this.requireDb().tracks.delete(id);
  }

  async getDraft(): Promise<Track | undefined> {
    return (await this.requireDb().drafts.get("draft"))?.track;
  }

  async saveDraft(track: Track): Promise<void> {
    await this.requireDb().drafts.put({ id: "draft", track });
  }

  async clearDraft(): Promise<void> {
    await this.requireDb().drafts.delete("draft");
  }
}

let cached: TrackRepository | undefined;

/** 当前环境使用的存储：浏览器用 IndexedDB，其余情况用内存 */
export function getRepository(): TrackRepository {
  if (!cached) {
    // 浏览器缺少 IndexedDB（隐私模式、内嵌 WebView 等）时退回内存实现，
    // 保证 save() 真的写进仓储；否则调用方会误报“已保存”，刷新后数据全丢。
    cached = typeof window === "undefined" || typeof indexedDB === "undefined"
      ? new MemoryTrackRepository()
      : new LocalTrackRepository();
  }
  return cached;
}

/** 测试或切换存储时替换当前实现 */
export function setRepository(repository: TrackRepository | undefined) {
  cached = repository;
}
