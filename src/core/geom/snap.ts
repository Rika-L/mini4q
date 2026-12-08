import { TURN_STEP } from "../model/types";
import { normalizeAngle } from "./math";
import type { FreePose } from "../model/types";
import { PORT_JOIN_DISTANCE, type PieceLayout, type TrackLayout } from "./layout";
import type { Pose } from "./sample";

/**
 * 自由摆放的吸附：拖动模块时，把它的入口或出口吸到其他模块的端口上；
 * 附近没有端口时吸到网格上，方便摆得整齐。
 */

/** 端口吸附的范围（厘米），与闭合判定使用同一个连接距离 */
export const SNAP_DISTANCE = PORT_JOIN_DISTANCE;
/** 朝向相差不超过一个旋转步长（15°）才允许吸附，吸附后朝向完全对齐 */
export const SNAP_HEADING = TURN_STEP;
/** 没有端口可吸时，位置吸附到的网格间距（厘米） */
export const SNAP_GRID = 5;

export interface SnapTarget {
  /** 吸附到的端口位置 */
  point: { x: number; y: number };
  /** 吸附的是被拖动模块的哪一端 */
  end: "entry" | "exit";
  /** 端口所属模块在序列中的位置 */
  index: number;
}

export interface SnapResult {
  pose: FreePose;
  /** 吸附到了端口时给出，用于在画布上提示 */
  target?: SnapTarget;
}

export interface SnapInput {
  /** 被拖动模块在序列中的位置 */
  index: number;
  /** 模块入口处的附加转角，吸附后的朝向要把它扣除 */
  turn: number;
  /** 拖动过程中模块的入口与出口位姿（未吸附） */
  entry: Pose;
  exit: Pose;
}

export function snapFreePose(layout: TrackLayout, input: SnapInput, grid = SNAP_GRID): SnapResult {
  const { index, turn, entry, exit } = input;
  let best: { distance: number; target: SnapTarget; heading: number } | undefined;

  const consider = (distance: number, end: "entry" | "exit", other: PieceLayout, port: Pose) => {
    const ownHeading = end === "entry" ? entry.heading : exit.heading;
    // 朝向相近才吸附，避免模块被吸到一个方向完全不同的端口上
    if (Math.abs(normalizeAngle(ownHeading - port.heading)) > SNAP_HEADING) return;
    if (best && best.distance <= distance) return;
    best = { distance, target: { point: { x: port.x, y: port.y }, end, index: other.index }, heading: port.heading };
  };

  for (const other of layout.pieces) {
    if (other.index === index || !other.def) continue;
    const toEntry = Math.hypot(entry.x - other.exit.x, entry.y - other.exit.y);
    if (toEntry <= SNAP_DISTANCE) consider(toEntry, "entry", other, other.exit);
    const toExit = Math.hypot(exit.x - other.entry.x, exit.y - other.entry.y);
    if (toExit <= SNAP_DISTANCE) consider(toExit, "exit", other, other.entry);
  }

  if (best) {
    const headingTurn = normalizeAngle(best.heading - (best.target.end === "entry" ? entry.heading : exit.heading));
    // 模块会先旋转到与端口一致，再平移；所以 entry→exit 向量也要跟着旋转。
    // 弯道尤其明显：不旋转这个向量，出口会偏离目标端口，看起来吸不准。
    const angle = (headingTurn * Math.PI) / 180;
    const dx = exit.x - entry.x;
    const dy = exit.y - entry.y;
    const rotatedDx = dx * Math.cos(angle) - dy * Math.sin(angle);
    const rotatedDy = dx * Math.sin(angle) + dy * Math.cos(angle);
    const fromExit = best.target.end === "exit";
    return {
      // 吸附后模块整体平移到端口上，并转到与端口一致的朝向；turn 仍然叠加在入口
      pose: {
        x: best.target.point.x - (fromExit ? rotatedDx : 0),
        y: best.target.point.y - (fromExit ? rotatedDy : 0),
        heading: normalizeAngle(entry.heading + headingTurn - turn),
      },
      target: best.target,
    };
  }

  const snap = (value: number) => (grid > 0 ? Math.round(value / grid) * grid : value);
  return { pose: { x: snap(entry.x), y: snap(entry.y), heading: normalizeAngle(entry.heading - turn) } };
}
