import { createId, createPiece } from "./model/factory";
import type { FreePose, Piece, Track } from "./model/types";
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

export type PiecePatch = Partial<Omit<Piece, "uid">>;

function commit(track: Track, pieces: Piece[], now?: Date): Track {
  // now 来自测试或外部调用；非 Date 原始值没有 getTime 会抛 TypeError，
  // Invalid Date 则没有可用的 ISO 字符串。与 createTrack 一致，只有有效 Date 实例才使用，
  // 其余一律回退到当前时间，保证编辑始终能提交。
  const timestamp = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const updatedAt = timestamp.toISOString();
  return { ...track, pieces, updatedAt };
}

function mapPiece(track: Track, uid: string, map: (piece: Piece) => Piece): Piece[] | null {
  let found = false;
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let index = 0; index < track.pieces.length; index++) {
    const piece = track.pieces[index]!;
    if (piece.uid !== uid) {
      pieces[index] = piece;
      continue;
    }
    if (found) {
      pieces[index] = piece;
      continue;
    }
    found = true;
    pieces[index] = map(piece);
  }
  return found ? pieces : null;
}

/** 损坏的自由位姿不能进入新副本，否则复制/粘贴会把 NaN/Infinity 扩散到整条赛道。 */
function sanitizeFree(pose: FreePose | undefined): FreePose | undefined {
  if (!pose) return undefined;
  return {
    ...pose,
    x: Number.isFinite(pose.x) ? pose.x : 0,
    y: Number.isFinite(pose.y) ? pose.y : 0,
    heading: normalizeAngle(pose.heading),
  };
}

/** Add a finite translation without letting extreme coordinates overflow to Infinity. */
function addFiniteCoordinate(value: number, delta: number): number {
  if (delta > 0 && value > Number.MAX_VALUE - delta) return Number.MAX_VALUE;
  if (delta < 0 && value < -Number.MAX_VALUE - delta) return -Number.MAX_VALUE;
  return value + delta;
}

function finiteRotationCoordinate(first: number, second: number): number {
  const value = first - second;
  if (Number.isFinite(value)) return value;
  if (first === Number.POSITIVE_INFINITY && second === Number.NEGATIVE_INFINITY) return Number.MAX_VALUE;
  if (first === Number.NEGATIVE_INFINITY && second === Number.POSITIVE_INFINITY) return -Number.MAX_VALUE;
  return Number.isFinite(first) ? first : -second;
}

/**
 * 模块身份只能由编辑流程分配；损坏的状态或导入补丁里即使带了 uid 也不能改写它，
 * 否则选择、撤销与赛道校验都会错位。这里去掉自带的 uid，其余字段原样保留。
 */
export function sanitizePiecePatch(patch: PiecePatch): PiecePatch {
  const clean: PiecePatch = {};
  for (const key in patch) {
    if (key === "uid" || !Object.prototype.hasOwnProperty.call(patch, key)) continue;
    const value = (patch as Record<string, unknown>)[key];
    // 损坏的转角会让 buildLayout 的入口朝向变成 NaN；与自由位姿一样直接丢弃非法补丁。
    if (key === "turn" && (typeof value !== "number" || !Number.isFinite(value))) continue;
    // 零件定义 id 是目录查询键；非法值会让 getPieceDef 抛错，直接丢弃这类补丁。
    if (key === "defId" && (typeof value !== "string" || !value)) continue;
    // 布尔开关来自外部补丁；原始值会进入布局镜像/反接判断并污染赛道数据，直接丢弃这类补丁。
    if ((key === "flip" || key === "reverse" || key === "autoTurn") && typeof value !== "boolean") continue;
    // 自由位姿来自拖拽/导入补丁；非空但非对象或坐标非有限会把 NaN/Infinity 写进赛道，
    // 与转角一致直接丢弃这类补丁。null/undefined 仍允许，用于清除 free。
    if (key === "free" && value !== null && value !== undefined && (
      typeof value !== "object" ||
      !Number.isFinite((value as FreePose).x) ||
      !Number.isFinite((value as FreePose).y) ||
      !Number.isFinite((value as FreePose).heading)
    )) continue;
    (clean as Record<string, unknown>)[key] = value;
  }
  return clean;
}

function freePoseEqual(a: FreePose | undefined, b: FreePose | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.heading === b.heading;
}

/** 按顺序合并补丁：逐份过滤非法字段，uid 始终由编辑流程分配，同一字段以后一次有效值为准。 */
export function mergePiecePatches(patches: Iterable<PiecePatch>): PiecePatch {
  const merged: PiecePatch = {};
  for (const patch of patches) {
    Object.assign(merged, sanitizePiecePatch(patch));
  }
  return merged;
}

/** 补丁是否包含至少一个与当前模块不同的自有属性；两类补丁共用，避免判重口径漂移。 */
function patchChangesPiece(patch: PiecePatch, piece: Piece): boolean {
  for (const key in patch) {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
    if (key === "free") {
      if (!freePoseEqual(patch.free, piece.free)) return true;
      continue;
    }
    if (patch[key as keyof PiecePatch] !== piece[key as keyof Piece]) return true;
  }
  return false;
}

/**
 * 插入模块：默认插在指定模块的后面（保持向后兼容）；`where` 为 "before" 时插在它前面。
 * 没有指定锚点时追加到末尾。返回新赛道和新模块的标识；找不到锚点时返回 null。
 */
export function insertPiece(
  track: Track,
  defId: string,
  afterUid: string | null = null,
  partial: Partial<Piece> = {},
  context: EditContext = {},
  where: "before" | "after" = "after",
): { track: Track; piece: Piece } | null {
  // 新模块必须拿到独立 uid；调用方当作模板传入的 partial 里若带 uid，
  // 直接展开会与现有模块撞号，导致选择/撤销作用于多个模块，赛道也通不过校验。
  const piece = createPiece(defId, { ...partial, defId, free: sanitizeFree(partial.free), uid: createId() });
  const index = afterUid ? track.pieces.findIndex((p) => p.uid === afterUid) : -1;
  if (afterUid && index < 0) return null;
  // 没有指定锚点时追加到末尾
  const at = index < 0 ? track.pieces.length : where === "before" ? index : index + 1;
  const pieces = [...track.pieces];
  pieces.splice(at, 0, piece);
  return { track: commit(track, pieces, context.now), piece };
}

/**
 * 删除模块：任意模块（含首件/起点）都可以删除。
 *
 * 删除后保留空位：紧随其后的模块会被固定在删除前的实际位置，而不是自动接到
 * 被删模块的前一个出口上。否则删除中间模块时，后面的整段会前移补上缺口。
 * 删除首件时没有前一个出口，后续模块同样固定在原地，避免整段赛道跳到原点。
 */
export function removePiece(track: Track, uid: string, context: EditContext = {}): Track {
  const index = track.pieces.findIndex((piece) => piece.uid === uid);
  if (index < 0) return track;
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
          heading: normalizeAngle(following.entry.heading - (Number.isFinite(piece.turn) ? piece.turn : 0)),
        },
      };
    }
  }
  return commit(track, pieces, context.now);
}

/**
 * 批量删除模块（多选）：任意模块（含起点）都可以删除。
 * 与 removePiece 一样，删除后把选区之后紧邻的模块固定在删除前的位置，
 * 避免后面的赛道整体前移补缺口。
 */
export function removePieces(track: Track, uids: ReadonlySet<string>, context: EditContext = {}): Track {
  if (uids.size === 0) return track;
  let removed = 0;
  for (let index = 0; index < track.pieces.length; index++) {
    if (uids.has(track.pieces[index]!.uid)) removed++;
  }
  if (removed === 0) return track;
  const laidOut = buildLayout(track).pieces;
  const pieces = track.pieces.filter((piece) => !uids.has(piece.uid));
  const laidOutByUid = new Map(laidOut.map((row) => [row.piece.uid, row]));
  const pinned = new Set<string>();
  for (let index = 0; index < track.pieces.length; index++) {
    if (!uids.has(track.pieces[index]!.uid)) continue;
    const successor = laidOut[index + 1];
    if (successor && !successor.piece.free && !uids.has(successor.piece.uid)) pinned.add(successor.piece.uid);
  }
  for (let index = 0; index < pieces.length; index++) {
    const piece = pieces[index]!;
    if (!pinned.has(piece.uid)) continue;
    const laidOutPiece = laidOutByUid.get(piece.uid)!;
    pieces[index] = {
      ...piece,
      free: {
        x: laidOutPiece.entry.x,
        y: laidOutPiece.entry.y,
        heading: normalizeAngle(laidOutPiece.entry.heading - (Number.isFinite(piece.turn) ? piece.turn : 0)),
      },
    };
  }
  return commit(track, pieces, context.now);
}

/** 修改模块的属性（转角、镜像等） */
export function updatePiece(
  track: Track,
  uid: string,
  patch: PiecePatch,
  context: EditContext = {},
): Track {
  const piece = findPiece(track, uid);
  if (!piece) return track;
  const safePatch = sanitizePiecePatch(patch);
  if (!patchChangesPiece(safePatch, piece)) return track;
  const pieces = mapPiece(track, uid, (target) => ({ ...target, ...safePatch }));
  return pieces ? commit(track, pieces, context.now) : track;
}

/**
 * 一次性把多个 uid 的补丁写回赛道，只遍历一次 track.pieces、只提交一次。
 * 同一 uid 出现多次时后一次补丁覆盖前一次，等价于连续调用 updatePiece。
 */
export function updatePieces(
  track: Track,
  patches: Iterable<readonly [string, PiecePatch]>,
  context: EditContext = {},
): Track {
  const byUid = new Map<string, PiecePatch>();
  for (const [uid, patch] of patches) {
    const prev = byUid.get(uid);
    byUid.set(uid, mergePiecePatches([...(prev ? [prev] : []), patch]));
  }
  if (byUid.size === 0) return track;
  let changed = false;
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let index = 0; index < track.pieces.length; index++) {
    const piece = track.pieces[index]!;
    const patch = byUid.get(piece.uid);
    if (!patch) {
      pieces[index] = piece;
      continue;
    }
    if (!patchChangesPiece(patch, piece)) {
      pieces[index] = piece;
      continue;
    }
    changed = true;
    pieces[index] = { ...piece, ...patch };
  }
  return changed ? commit(track, pieces, context.now) : track;
}

/** 调整模块入口处的附加转角。delta 为正数逆时针（逆旋），为负数顺时针（顺旋） */
export function rotatePiece(track: Track, uid: string, delta: number, context: EditContext = {}): Track {
  const angle = normalizeAngle(delta);
  if (!angle) return track;
  return updatePiece(track, uid, { turn: normalizeAngle((findPiece(track, uid)?.turn ?? 0) + angle) }, context);
}

/**
 * 整条赛道绕原点旋转。delta 为正数逆时针、负数顺时针（度）。
 *
 * 顺序拼接的模块由首件朝向串联，因此没有 free 的首件只需把转角加上 delta；
 * 带 free 的首件与其它自由摆放模块一样使用绝对坐标，必须把位置与朝向都绕原点旋转。
 * 各模块之间的相对关系与高度保持不变。
 */
export function rotateTrack(track: Track, delta: number, context: EditContext = {}): Track {
  const angle = normalizeAngle(delta);
  if (!angle || track.pieces.length === 0) return track;
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let index = 0; index < track.pieces.length; index++) {
    const piece = track.pieces[index]!;
    if (index === 0 && !piece.free) {
      pieces[index] = { ...piece, turn: normalizeAngle((piece.turn ?? 0) + angle) };
      continue;
    }
    if (!piece.free) {
      pieces[index] = piece;
      continue;
    }
    const { x, y, heading } = piece.free;
    // 导入或外部写入的非法坐标不能参与旋转，否则整个自由位姿变成 NaN/Infinity。
    const finiteX = Number.isFinite(x) ? x : 0;
    const finiteY = Number.isFinite(y) ? y : 0;
    pieces[index] = {
      ...piece,
      free: {
        ...piece.free,
        x: finiteRotationCoordinate(finiteX * cosine, finiteY * sine),
        y: finiteRotationCoordinate(finiteX * sine, -finiteY * cosine),
        heading: normalizeAngle(heading + angle),
      },
    };
  }
  return commit(track, pieces, context.now);
}

/**
 * 左右镜像选中的模块。
 * 自动转向的弯道由 resolveAutoTurn 决定镜像，直接改 flip 不会改变形状；
 * 所以手动镜像时一并退出自动转向，让这次操作立即生效。
 */
export function toggleFlip(track: Track, uid: string, context: EditContext = {}): Track {
  const index = track.pieces.findIndex((piece) => piece.uid === uid);
  if (index < 0) return track;
  const piece = track.pieces[index]!;
  // 自动转向弯道的实际镜像由布局择优决定，可能与存储的 flip 不同；直接翻转存储值
  // 再退出自动转向会得到与当前形状相同的镜像，镜像操作看起来毫无变化。
  const resolvedFlip = buildLayout(track).pieces[index]?.flip ?? piece.flip;
  return updatePiece(track, uid, { flip: !resolvedFlip, autoTurn: false }, context);
}

/** 清空赛道：删除全部模块，回到空画布 */
export function clearTrack(track: Track, context: EditContext = {}): Track {
  if (track.pieces.length === 0) return track;
  return commit(track, [], context.now);
}

export function findPiece(track: Track, uid: string | null): Piece | undefined {
  if (!uid) return undefined;
  return track.pieces.find((piece) => piece.uid === uid);
}

/**
 * 批量旋转：只对 uid 集合内的模块生效。
 * - 顺序拼接模块（无 free）：叠加 turn，跟随整条链路的朝向变化；
 * - 自由摆放模块：位置绕选区枢轴旋转、朝向叠加 delta。
 * 枢轴取选区第一个模块的入口，整体绕它转动，选区外模块不受影响。
 */
export function rotatePieces(track: Track, uids: ReadonlySet<string>, delta: number, context: EditContext = {}): Track {
  const angle = normalizeAngle(delta);
  if (!angle || uids.size === 0) return track;
  const layout = buildLayout(track);
  const selected = layout.pieces.filter((piece) => uids.has(piece.piece.uid) && piece.def);
  if (selected.length === 0) return track;
  const pivot = selected[0]!.entry;
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let pieceIndex = 0; pieceIndex < track.pieces.length; pieceIndex++) {
    const piece = track.pieces[pieceIndex]!;
    if (!uids.has(piece.uid)) {
      pieces[pieceIndex] = piece;
      continue;
    }
    if (!piece.free) {
      pieces[pieceIndex] = { ...piece, turn: normalizeAngle((piece.turn ?? 0) + angle) };
      continue;
    }
    const dx = piece.free.x - pivot.x;
    const dy = piece.free.y - pivot.y;
    const finiteDx = Number.isFinite(dx) ? dx : 0;
    const finiteDy = Number.isFinite(dy) ? dy : 0;
    const finitePivotX = Number.isFinite(pivot.x) ? pivot.x : 0;
    const finitePivotY = Number.isFinite(pivot.y) ? pivot.y : 0;
    const offsetX = finiteRotationCoordinate(finiteDx * cosine, finiteDy * sine);
    const offsetY = finiteRotationCoordinate(finiteDx * sine, -finiteDy * cosine);
    pieces[pieceIndex] = {
      ...piece,
      free: {
        ...piece.free,
        x: addFiniteCoordinate(finitePivotX, offsetX),
        y: addFiniteCoordinate(finitePivotY, offsetY),
        heading: normalizeAngle(piece.free.heading + angle),
      },
    };
  }
  return commit(track, pieces, context.now);
}

/**
 * 批量平移：把选区模块整体移动 (dx, dy)。
 * 顺序拼接模块会被转成自由摆放（记录其当前入口），从而脱离上游、整组一起移动。
 */
export function translatePieces(track: Track, uids: ReadonlySet<string>, dx: number, dy: number, context: EditContext = {}): Track {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0) || uids.size === 0) return track;
  // 选区 uid 都不在赛道里时没有可移动的模块，避免提交只改了时间戳的空撤销步。
  if (!track.pieces.some((piece) => uids.has(piece.uid))) return track;
  const layout = buildLayout(track);
  const byUid = new Map<string, (typeof layout.pieces)[number]>();
  for (let index = 0; index < layout.pieces.length; index++) {
    const laidOut = layout.pieces[index]!;
    byUid.set(laidOut.piece.uid, laidOut);
  }
  const pieces: Piece[] = new Array(track.pieces.length);
  for (let pieceIndex = 0; pieceIndex < track.pieces.length; pieceIndex++) {
    const piece = track.pieces[pieceIndex]!;
    if (!uids.has(piece.uid)) {
      pieces[pieceIndex] = piece;
      continue;
    }
    const laidOut = byUid.get(piece.uid)!;
    const positioned = piece.free ?? {
      x: laidOut.entry.x,
      y: laidOut.entry.y,
      heading: normalizeAngle(laidOut.entry.heading - (piece.turn ?? 0)),
    };
    // autoTurn 弯道的实际镜像由布局解析得出；转成自由模块后不再重算转向，
    // 必须把解析出的 flip 写死，否则丢掉 autoTurn 时会退回 piece.flip 让形状翻转。
    const resolvedFlip = piece.autoTurn ? laidOut.flip : piece.flip;
    // 损坏的自由位姿（或上游模块的非有限布局入口）参与平移会把坐标污染成 NaN/Infinity；
    // 与旋转操作一致，无法使用的坐标按原点处理，保证平移结果始终有限可用。
    const baseX = Number.isFinite(positioned.x) ? positioned.x : 0;
    const baseY = Number.isFinite(positioned.y) ? positioned.y : 0;
    pieces[pieceIndex] = {
      ...piece,
      autoTurn: false,
      flip: resolvedFlip,
      free: { ...positioned, x: addFiniteCoordinate(baseX, dx), y: addFiniteCoordinate(baseY, dy) },
    };
  }
  return commit(track, pieces, context.now);
}

/**
 * 复制模块：在选区最后一块之后插入一份完整副本（新 uid），保留转角、镜像、反接与自由位姿。
 * 连续选区作为一整段复制，副本之间的顺序与原来一致；未选中的模块保持原位。
 * 返回新赛道与新增模块的 uid，便于调用方把选中项移到副本上。
 */
export function duplicatePieces(
  track: Track,
  uids: ReadonlySet<string>,
  context: EditContext = {},
): { track: Track; newUids: string[] } | null {
  if (uids.size === 0) return null;
  const indices: number[] = [];
  for (let index = 0; index < track.pieces.length; index++) {
    if (uids.has(track.pieces[index]!.uid)) indices.push(index);
  }
  if (indices.length === 0) return null;
  const last = indices[indices.length - 1]!;
  const clones: Piece[] = new Array(indices.length);
  const newUids: string[] = new Array(indices.length);
  for (let cloneIndex = 0; cloneIndex < indices.length; cloneIndex++) {
    const index = indices[cloneIndex]!;
    const source = track.pieces[index]!;
    const clone: Piece = { ...source, uid: createId(), free: sanitizeFree(source.free) };
    clones[cloneIndex] = clone;
    newUids[cloneIndex] = clone.uid;
  }
  const pieces = [...track.pieces];
  pieces.splice(last + 1, 0, ...clones);
  return { track: commit(track, pieces, context.now), newUids };
}

/**
 * 把一组模块（已带全新 uid）插入赛道指定模块之后。
 * copy/paste 用：复制时保留原 uid 仅用于记忆，粘贴时先生成新 uid 再调用本函数。
 */
export function pastePieces(
  track: Track,
  piecesToPaste: readonly Piece[],
  afterUid: string | null = null,
  context: EditContext = {},
): { track: Track; pieces: Piece[] } | null {
  if (piecesToPaste.length === 0) return null;
  const index = afterUid ? track.pieces.findIndex((piece) => piece.uid === afterUid) : -1;
  if (afterUid && index < 0) return null;
  const at = index < 0 ? track.pieces.length : index + 1;
  const clones: Piece[] = new Array(piecesToPaste.length);
  for (let index = 0; index < piecesToPaste.length; index++) {
    const piece = piecesToPaste[index]!;
    clones[index] = {
      ...piece,
      uid: createId(),
      free: sanitizeFree(piece.free),
    };
  }
  const pieces = [...track.pieces];
  pieces.splice(at, 0, ...clones);
  return { track: commit(track, pieces, context.now), pieces: clones };
}
