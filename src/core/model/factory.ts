import { trackSchema } from "./schema";
import type { Piece, Track } from "./types";

/** 生成浏览器内唯一的标识 */
export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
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

/** 新建赛道：只有起点模块 */
export function createTrack(options: CreateTrackOptions = {}): Track {
  const now = (options.now ?? new Date()).toISOString();
  return trackSchema.parse({
    version: 1,
    id: createId(),
    name: options.name ?? "新建赛道",
    rails: options.rails ?? 5,
    createdAt: now,
    updatedAt: now,
    pieces: [createPiece(options.startDefId ?? "start")],
  });
}
