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
  const template: Partial<Piece> = partial && typeof partial === "object" ? partial : {};
  const rawFree = template.free;
  const free = rawFree && typeof rawFree === "object"
    ? {
        ...rawFree,
        x: Number.isFinite(rawFree.x) ? rawFree.x : 0,
        y: Number.isFinite(rawFree.y) ? rawFree.y : 0,
        heading: Number.isFinite(rawFree.heading) ? rawFree.heading : 0,
      }
    : undefined;
  const uid = typeof template.uid === "string" && template.uid ? template.uid : createId();
  const turn = typeof template.turn === "number" && Number.isFinite(template.turn) ? template.turn : 0;
  const flip = typeof template.flip === "boolean" && !Number.isNaN(template.flip) ? template.flip : false;
  // 模板里的 defId 来自外部复制/草稿数据；非法值会污染目录查询与校验，按调用方传入的 defId 回退。
  const safeDefId = typeof template.defId === "string" && template.defId ? template.defId : defId;
  const piece: Piece = { uid, ...template, free, defId: safeDefId, turn, flip };
  // reverse/autoTurn 是可选字段：未提供时保持缺省，提供但损坏时回退 false，
  // 避免给直道凭空写入转向数据破坏既有行为。
  if (Object.prototype.hasOwnProperty.call(template, "reverse")) {
    piece.reverse = typeof template.reverse === "boolean" && !Number.isNaN(template.reverse) ? template.reverse : false;
  }
  if (Object.prototype.hasOwnProperty.call(template, "autoTurn")) {
    piece.autoTurn = typeof template.autoTurn === "boolean" && !Number.isNaN(template.autoTurn) ? template.autoTurn : false;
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
  const config: CreateTrackOptions = options && typeof options === "object" ? options : {};
  // 调用方传入 Invalid Date 时 toISOString 会抛 RangeError，连空赛道都建不出来；
  // 导入/持久化数据里的 now 还可能是字符串、数字等原始值；只有有效的 Date 实例才使用，
  // 其余一律与缺省参数一致回退到当前时间，保证工厂函数始终返回合法赛道。
  const timestamp = config.now instanceof Date && !Number.isNaN(config.now.getTime()) ? config.now : new Date();
  const now = timestamp.toISOString();
  // startDefId 来自调用方配置或外部入口；非字符串/空串会让 createPiece 产出非法 defId，
  // 在最终 schema.parse 抛错。与非法轨数一致，损坏时按空画布处理。
  const startDefId = typeof config.startDefId === "string" && config.startDefId ? config.startDefId : null;
  const pieces = startDefId ? [createPiece(startDefId)] : [];
  const name = typeof config.name === "string" ? sanitizeTrackName(config.name) : "";
  // rails 可能来自外部配置/持久化数据；与 buildLayout 的口径一致，只认 3/5，
  // 其余（含非法原始值）回退默认五轨，避免严格 schema.parse 抛错导致连空赛道都建不出来。
  const rails = config.rails === 3 || config.rails === 5 ? config.rails : 5;
  return trackSchema.parse({
    version: 1,
    id: createId(),
    name: name || "新建赛道",
    rails,
    createdAt: now,
    updatedAt: now,
    pieces,
  });
}
