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
  const uid = typeof partial.uid === "string" && partial.uid ? partial.uid : createId();
  const turn = typeof partial.turn === "number" && Number.isFinite(partial.turn) ? Math.trunc(partial.turn) : 0;
  const flip = typeof partial.flip === "boolean" && !Number.isNaN(partial.flip) ? partial.flip : false;
  const piece: Piece = { uid, defId, ...partial, turn, flip };
  // reverse/autoTurn 是可选字段：未提供时保持缺省，提供但损坏时回退 false，
  // 避免给直道凭空写入转向数据破坏既有行为。
  if (Object.prototype.hasOwnProperty.call(partial, "reverse")) {
    piece.reverse = typeof partial.reverse === "boolean" && !Number.isNaN(partial.reverse) ? partial.reverse : false;
  }
  if (Object.prototype.hasOwnProperty.call(partial, "autoTurn")) {
    piece.autoTurn = typeof partial.autoTurn === "boolean" && !Number.isNaN(partial.autoTurn) ? partial.autoTurn : false;
  }
  piece.uid = uid;
  return piece;
}

export interface CreateTrackOptions {
  name?: string;
  rails?: Track["rails"];
  now?: Date;
  startDefId?: string;
}

/** 新建赛道：默认空画布；显式指定 startDefId 时才预置起点（供测试与特殊入口使用） */
export function createTrack(options: CreateTrackOptions = {}): Track {
  // 调用方传入 Invalid Date 时 toISOString 会抛 RangeError，连空赛道都建不出来；
  // 与缺省参数一致回退到当前时间，保证工厂函数始终返回合法赛道。
  const timestamp = options.now ?? new Date();
  const now = (Number.isNaN(timestamp.getTime()) ? new Date() : timestamp).toISOString();
  const pieces = options.startDefId ? [createPiece(options.startDefId)] : [];
  const name = typeof options.name === "string" ? sanitizeTrackName(options.name) : "";
  return trackSchema.parse({
    version: 1,
    id: createId(),
    name: name || "新建赛道",
    rails: options.rails ?? 5,
    createdAt: now,
    updatedAt: now,
    pieces,
  });
}
