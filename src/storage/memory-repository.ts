import type { Track } from "@/core/model/types";
import { sortByNewest, type SavedTrackMeta, type TrackRepository } from "./repository";

/**
 * 内存实现：保存在当前页面的变量里，刷新即丢失。
 * 用于单元测试，以及浏览器不支持 IndexedDB 时的兜底。
 */
export class MemoryTrackRepository implements TrackRepository {
  private readonly tracks = new Map<string, { track: Track; thumbnail?: string }>();
  private draft: Track | undefined;

  async list(): Promise<SavedTrackMeta[]> {
    const result: SavedTrackMeta[] = [];
    for (const { track, thumbnail } of this.tracks.values()) {
      const meta = toMeta(track);
      if (!meta) continue;
      result.push(typeof thumbnail === "string" ? { ...meta, thumbnail } : meta);
    }
    return sortByNewest(result);
  }

  async get(id: string): Promise<Track | undefined> {
    return this.tracks.get(id)?.track;
  }

  async save(track: Track, thumbnail?: string): Promise<void> {
    // 赛道可能来自损坏的导入/持久化数据；缺 id 或非对象直接写进 Map 会让 list()
    // 生成畸形摘要并污染内存仓储，忽略这类无法索引的条目。
    if (!track || typeof track !== "object" || typeof track.id !== "string") return;
    // 未提供缩略图时保留原值：重命名等场景只改赛道内容，不应清空已有缩略图
    const previous = this.tracks.get(track.id)?.thumbnail;
    this.tracks.set(track.id, { track, thumbnail: thumbnail ?? previous });
  }

  async remove(id: string): Promise<void> {
    this.tracks.delete(id);
  }

  async getDraft(): Promise<Track | undefined> {
    return this.draft;
  }

  async saveDraft(track: Track): Promise<void> {
    this.draft = track;
  }

  async clearDraft(): Promise<void> {
    this.draft = undefined;
  }
}

function toMeta(track: Track): SavedTrackMeta | undefined {
  if (!track || typeof track !== "object") return undefined;
  const { id, name, updatedAt } = track;
  if (typeof id !== "string" || typeof name !== "string" || typeof updatedAt !== "string") return undefined;
  return { id, name, updatedAt };
}
