import { updatePiece } from "../edit";
import { TURN_STEP, type FreePose, type Track } from "../model/types";
import { distance, normalizeAngle, rotate } from "./math";
import { buildLayout, CLOSE_TOLERANCE, PORT_JOIN_DISTANCE, type PieceLayout, type TrackLayout } from "./layout";

/**
 * 赛道自动对齐：把「靠得很近但没接上」的自由摆放模块吸附到最近的端口。
 *
 * 拖动过的模块、以及被旋转后端口偏移的顺序模块，都可能留下肉眼可见的缝隙。
 * 这里按端口位置扫描整条赛道，命中后写入 free 位姿（顺序模块会就此脱离自动续接），
 * 但不碰模块顺序、turn、镜像，也不把已经对准的接缝挪开。
 */

/** 检测范围（厘米）：覆盖肉眼可见但未接上的接缝，小于最短拼接间距，避免误吸到隔了一块的端口 */
export const AUTO_ALIGN_DISTANCE = 60;
/** 允许自动修正的朝向偏差（度）：超过三个旋转步长视为故意转向，不自动改 */
export const AUTO_ALIGN_HEADING = TURN_STEP * 3;

type End = "entry" | "exit";

export interface Misalignment {
  /** 需要移动的模块下标 */
  index: number;
  uid: string;
  /** 移动模块的哪一端去对接 */
  end: End;
  /** 目标模块下标与目标端 */
  targetIndex: number;
  targetEnd: End;
  /** 当前端口间距（厘米）与朝向偏差（度） */
  gap: number;
  headingDiff: number;
  /** 对齐后应写回 free 的位姿 */
  pose: FreePose;
}

function portOf(piece: PieceLayout, end: End) {
  return end === "entry" ? piece.entry : piece.exit;
}

function usable(piece: PieceLayout): boolean {
  return Boolean(piece.def && piece.samples.outline.length > 0);
}

/** 端口是否已经在视觉上对齐：距离小于接缝容差 */
function wellConnected(pieces: PieceLayout[], index: number, end: End): boolean {
  const port = portOf(pieces[index]!, end);
  return pieces.some((other) => {
    if (other.index === index || !usable(other)) return false;
    const target = portOf(other, "entry");
    return distance(port.x, port.y, target.x, target.y) <= CLOSE_TOLERANCE.position
      || distance(port.x, port.y, portOf(other, "exit").x, portOf(other, "exit").y) <= CLOSE_TOLERANCE.position;
  });
}

function nearestPortDistance(pieces: PieceLayout[], index: number, point: { x: number; y: number }): number {
  let best = Infinity;
  for (const other of pieces) {
    if (other.index === index || !usable(other)) continue;
    best = Math.min(
      best,
      distance(point.x, point.y, other.entry.x, other.entry.y),
      distance(point.x, point.y, other.exit.x, other.exit.y),
    );
  }
  return best;
}

/**
 * 找出布局里所有「近而未接」的端口，每个模块的每端只保留最合适的一个目标。
 * 结果按间距从小到大排序，供 UI 显示数量、供自动对齐逐处修复。
 */
export function findMisalignments(layout: TrackLayout): Misalignment[] {
  const pieces = layout.pieces;
  const bestByEnd = new Map<string, Misalignment>();

  // 起点作为锚点：否则起点与紧邻模块同时靠近时，会优先把起点挪走、带着整条赛道偏移
  for (const own of pieces) {
    if (own.index === 0 || !usable(own)) continue;

    for (const end of ["entry", "exit"] as const) {
      // 已经接好的端不要再挪去追别的端口；否则刚对齐到上一个出口的模块
      // 会立刻被同一个起点的另一个端口拉走
      if (wellConnected(pieces, own.index, end)) continue;
      const a = portOf(own, end);
      const otherEnd: End = end === "entry" ? "exit" : "entry";

      for (const other of pieces) {
        if (other.index === own.index || !usable(other)) continue;

        for (const targetEnd of ["entry", "exit"] as const) {
          const b = portOf(other, targetEnd);
          const gap = distance(a.x, a.y, b.x, b.y);
          if (gap <= CLOSE_TOLERANCE.position || gap > AUTO_ALIGN_DISTANCE) continue;

          // 模块不分头尾：同类端相接时目标朝向要翻 180°，与拖动吸附的规则一致
          const straight = b.heading;
          const flipped = normalizeAngle(b.heading + 180);
          const targetHeading = Math.abs(normalizeAngle(a.heading - straight)) <= Math.abs(normalizeAngle(a.heading - flipped))
            ? straight
            : flipped;
          const headingDiff = Math.abs(normalizeAngle(a.heading - targetHeading));
          if (headingDiff > AUTO_ALIGN_HEADING) continue;

          const angle = normalizeAngle(targetHeading - a.heading);
          const [dx, dy] = rotate(own.exit.x - own.entry.x, own.exit.y - own.entry.y, angle);
          // 顺序拼接的模块没有 free，用当前入口位姿扣掉 turn 后作为写回基准
          const free: FreePose = own.piece.free ?? {
            x: own.entry.x,
            y: own.entry.y,
            heading: normalizeAngle(own.entry.heading - own.piece.turn),
          };
          const pose: FreePose = {
            x: end === "entry" ? b.x : b.x - dx,
            y: end === "entry" ? b.y : b.y - dy,
            heading: normalizeAngle(free.heading + angle),
          };

          // 另一端本来已经接好时，不能为了修这端把那端拆开
          if (wellConnected(pieces, own.index, otherEnd)) {
            const movedOther = end === "entry" ? { x: pose.x + dx, y: pose.y + dy } : { x: pose.x, y: pose.y };
            if (nearestPortDistance(pieces, own.index, movedOther) > PORT_JOIN_DISTANCE) continue;
          }

          // 两端都贴到同一个模块的另一端 = 整块重叠，不是接缝
          const oppositeTarget = portOf(other, targetEnd === "entry" ? "exit" : "entry");
          const movedOther = end === "entry" ? { x: pose.x + dx, y: pose.y + dy } : { x: pose.x, y: pose.y };
          if (distance(movedOther.x, movedOther.y, oppositeTarget.x, oppositeTarget.y) <= CLOSE_TOLERANCE.position) continue;

          const candidate: Misalignment = { index: own.index, uid: own.piece.uid, end, targetIndex: other.index, targetEnd, gap, headingDiff, pose };
          const key = `${own.index}:${end}`;
          const current = bestByEnd.get(key);
          if (!current || candidate.gap < current.gap - 1e-6 || (Math.abs(candidate.gap - current.gap) <= 1e-6 && candidate.headingDiff < current.headingDiff)) {
            bestByEnd.set(key, candidate);
          }
        }
      }
    }
  }

  // 先修最明显的缝隙；同样明显时修后面的模块，保持起点稳定
  return [...bestByEnd.values()].sort((a, b) => a.gap - b.gap || a.headingDiff - b.headingDiff || b.index - a.index);
}

/** 一次一键对齐的入口：返回新赛道与修复处数 */
export function autoAlignTrack(track: Track): { track: Track; count: number } {
  const applied = new Set<string>();
  let next = track;
  const limit = Math.max(1, track.pieces.length * 2);

  for (let step = 0; step < limit; step++) {
    const candidates = findMisalignments(buildLayout(next)).filter(
      (item) => !applied.has(`${item.uid}:${item.end}:${item.targetIndex}:${item.targetEnd}`),
    );
    const best = candidates[0];
    if (!best) break;
    applied.add(`${best.uid}:${best.end}:${best.targetIndex}:${best.targetEnd}`);
    next = updatePiece(next, best.uid, { free: best.pose });
  }

  return { track: next, count: applied.size };
}
