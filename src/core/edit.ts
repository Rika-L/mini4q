import { createPiece } from "./model/factory";
import type { Piece, Track } from "./model/types";
import { buildLayout } from "./geom/layout";
import { normalizeAngle } from "./geom/math";

/**
 * 赛道编辑操作：对模块序列的增删改。
 * 全部是纯函数，返回新的赛道对象，不修改传入的赛道。
 * 界面层通过状态仓库调用这些函数，撤销重做由状态仓库负责。
 */

export interface EditContext {
  /** 写入 updatedAt 的时刻，测试时可以固定 */
  now?: Date;
}

function commit(track: Track, pieces: Piece[], now?: Date): Track {
  return { ...track, pieces, updatedAt: (now ?? new Date()).toISOString() };
}

function mapPiece(track: Track, uid: string, map: (piece: Piece) => Piece): Piece[] | null {
  let found = false;
  const pieces = track.pieces.map((piece) => {
    if (piece.uid !== uid) return piece;
    found = true;
    return map(piece);
  });
  return found ? pieces : null;
}

/**
 * 插入模块：有选中模块时插在它后面，否则追加到末尾。
 * 返回新赛道和新模块的标识；找不到插入位置时返回 null。
 */
export function insertPiece(
  track: Track,
  defId: string,
  afterUid: string | null = null,
  partial: Partial<Piece> = {},
  context: EditContext = {},
): { track: Track; piece: Piece } | null {
  const piece = createPiece(defId, partial);
  const index = afterUid ? track.pieces.findIndex((p) => p.uid === afterUid) : -1;
  if (afterUid && index < 0) return null;
  // 没有指定位置（或选中的是末尾模块）时追加到末尾
  const at = index < 0 ? track.pieces.length : index + 1;
  const pieces = [...track.pieces];
  pieces.splice(at, 0, piece);
  return { track: commit(track, pieces, context.now), piece };
}

/**
 * 删除模块。起点是赛道的基础，不能删除。
 *
 * 删除后保留空位：紧随其后的模块会被固定在删除前的实际位置，而不是自动接到
 * 被删模块的前一个出口上。否则删除中间模块时，后面的整段会前移补上缺口。
 */
export function removePiece(track: Track, uid: string, context: EditContext = {}): Track {
  const index = track.pieces.findIndex((piece) => piece.uid === uid);
  if (index <= 0) return track;
  const following = buildLayout(track).pieces[index + 1];
  const pieces = track.pieces.filter((piece) => piece.uid !== uid);
  if (following && !following.piece.free) {
    const at = pieces.findIndex((piece) => piece.uid === following.piece.uid);
    const piece = pieces[at];
    if (piece) {
      pieces[at] = {
        ...piece,
        free: {
          x: following.entry.x,
          y: following.entry.y,
          heading: normalizeAngle(following.entry.heading - piece.turn),
        },
      };
    }
  }
  return commit(track, pieces, context.now);
}

/** 修改模块的属性（转角、镜像等） */
export function updatePiece(
  track: Track,
  uid: string,
  patch: Partial<Omit<Piece, "uid">>,
  context: EditContext = {},
): Track {
  const pieces = mapPiece(track, uid, (piece) => ({ ...piece, ...patch }));
  return pieces ? commit(track, pieces, context.now) : track;
}

/** 调整模块入口处的附加转角。delta 为正数逆时针（逆旋），为负数顺时针（顺旋） */
export function rotatePiece(track: Track, uid: string, delta: number, context: EditContext = {}): Track {
  if (delta === 0) return track;
  return updatePiece(track, uid, { turn: normalizeAngle((findPiece(track, uid)?.turn ?? 0) + delta) }, context);
}

/**
 * 整条赛道绕起点旋转。delta 为正数逆时针、负数顺时针（度）。
 *
 * 顺序拼接的模块由起点朝向串联，因此只需把起点转角加上 delta；
 * 自由摆放的模块使用绝对坐标，必须把位置与朝向都绕原点旋转。
 * 各模块之间的相对关系与高度保持不变。
 */
export function rotateTrack(track: Track, delta: number, context: EditContext = {}): Track {
  if (!delta) return track;
  const radians = (delta * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const pieces = track.pieces.map((piece, index) => {
    if (index === 0) return { ...piece, turn: normalizeAngle((piece.turn ?? 0) + delta) };
    if (!piece.free) return piece;
    const { x, y, heading } = piece.free;
    return {
      ...piece,
      free: {
        ...piece.free,
        x: x * cosine - y * sine,
        y: x * sine + y * cosine,
        heading: normalizeAngle(heading + delta),
      },
    };
  });
  return commit(track, pieces, context.now);
}

/**
 * 左右镜像选中的模块。
 * 自动转向的弯道由 resolveAutoTurn 决定镜像，直接改 flip 不会改变形状；
 * 所以手动镜像时一并退出自动转向，让这次操作立即生效。
 */
export function toggleFlip(track: Track, uid: string, context: EditContext = {}): Track {
  const pieces = mapPiece(track, uid, (piece) => ({ ...piece, flip: !piece.flip, autoTurn: false }));
  return pieces ? commit(track, pieces, context.now) : track;
}

/** 清空赛道：只保留起点，并复位起点的转角 */
export function clearTrack(track: Track, context: EditContext = {}): Track {
  const start = track.pieces[0];
  if (!start) return track;
  // 起点也可能被自由拖动过，清空时连同位置和朝向一起复位到原点
  const alreadyReset = start.turn === 0 && !start.free;
  if (track.pieces.length === 1 && alreadyReset) return track;
  return commit(track, [{ ...start, turn: 0, free: undefined }], context.now);
}

export function findPiece(track: Track, uid: string | null): Piece | undefined {
  if (!uid) return undefined;
  return track.pieces.find((piece) => piece.uid === uid);
}
