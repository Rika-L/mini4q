import { trackSchema } from "./schema";
import type { Piece, Track } from "./types";
import { sanitizeTrackName } from "@/lib/file-name";

/** 生成浏览器内唯一的标识 */
export function createId(): string {
  // 局域网 HTTP 等非安全上下文里 crypto 存在但没有 randomUUID，必须检查函数类型
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPiece(defId: string, partial: Partial<Piece> = {}): Piece {
  return { uid: createId(), defId, turn: 0, flip: false, ...partial };
}

export interface CreateTrackOptions {
  name?: string;
  rails?: Track["rails"];
  now?: Date;
  startDefId?: string;
}

/** 新建赛道：默认空画布；显式指定 startDefId 时才预置起点（供测试与特殊入口使用） */
export function createTrack(options: CreateTrackOptions = {}): Track {
  const now = (options.now ?? new Date()).toISOString();
  const pieces = options.startDefId ? [createPiece(options.startDefId)] : [];
  return trackSchema.parse({
    version: 1,
    id: createId(),
    name: sanitizeTrackName(options.name ?? "新建赛道") || "新建赛道",
    rails: options.rails ?? 5,
    createdAt: now,
    updatedAt: now,
    pieces,
  });
}
