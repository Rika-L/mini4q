import { getPieceDef } from "../catalog";
import type { Piece, PieceDef, RailCount, Track } from "../model/types";
import { distance, normalizeAngle } from "./math";
import { originPose, samplePiece, type PieceSamples, type Pose, type Point } from "./sample";

/**
 * 摆放算法：从起点开始，依次算出每个模块的入口位姿、出口位姿和采样点，
 * 再判断赛道是否闭合并统计长度与占地。
 */

/** 单位厘米。五轨 60 cm 来自零件规范；三轨按车道宽 11.5 cm × 3 加护墙取 36 cm */
export const TRACK_WIDTH: Record<RailCount, number> = { 3: 36, 5: 60 };

/** 闭合判定容差 */
export const CLOSE_TOLERANCE = {
  /** 位置（厘米） */
  position: 1,
  /** 朝向（度） */
  heading: 1,
  /** 高度（毫米） */
  height: 2,
};

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PieceLayout {
  index: number;
  piece: Piece;
  /** 目录中找不到该模块时为 undefined，此时模块按零长度处理 */
  def: PieceDef | undefined;
  entry: Pose;
  exit: Pose;
  samples: PieceSamples;
  bounds: Bounds;
}

export interface Closure {
  closed: boolean;
  /** 末尾出口相对起点入口的偏差 */
  offset: number;
  headingDiff: number;
  heightDiff: number;
}

export interface TrackStats {
  pieceCount: number;
  /** 官方圈长之和（米） */
  totalLength: number;
  /** 中心线长度之和（厘米） */
  centerlineLength: number;
  /** 尺寸为估算值的模块数量 */
  estimatedPieces: number;
  /** 难点模块数量 */
  challengeCount: number;
  /** 最高点高度（毫米） */
  maxHeight: number;
  /** 所有模块占地（含赛道宽度）的外接矩形，厘米 */
  footprint: { w: number; h: number };
  bounds: Bounds;
}

export interface TrackLayout {
  pieces: PieceLayout[];
  closure: Closure;
  stats: TrackStats;
  /** 赛道总宽度（厘米） */
  trackWidth: number;
}

export type PieceLookup = (defId: string) => PieceDef | undefined;

export function buildLayout(track: Track, lookup: PieceLookup = getPieceDef): TrackLayout {
  const width = TRACK_WIDTH[track.rails];
  const pieces: PieceLayout[] = [];
  let pose = originPose();

  track.pieces.forEach((piece, index) => {
    const def = lookup(piece.defId);
    // 顺旋、逆旋产生的附加转角作用在模块入口
    const entry: Pose = { ...pose, heading: pose.heading + piece.turn };
    if (!def) {
      pieces.push({
        index,
        piece,
        def,
        entry,
        exit: entry,
        samples: { entry, exit: entry, centerline: [], left: [], right: [], outline: [] },
        bounds: boundsOf([entry]),
      });
      return;
    }
    const samples = samplePiece(def, entry, piece.flip, width);
    pose = samples.exit;
    pieces.push({ index, piece, def, entry, exit: samples.exit, samples, bounds: boundsOf(samples.outline) });
  });

  return {
    pieces,
    closure: checkClosure(track.pieces.length, pose, pieces[0]?.entry),
    stats: computeStats(track, pieces),
    trackWidth: width,
  };
}

/** 末尾出口回到起点入口，且朝向和高度一致，视为闭合 */
export function checkClosure(count: number, exit: Pose, start: Pose): Closure {
  const offset = distance(exit.x, exit.y, start.x, start.y);
  const headingDiff = normalizeAngle(exit.heading - start.heading);
  const heightDiff = exit.z - start.z;
  const closed =
    count > 1 &&
    offset <= CLOSE_TOLERANCE.position &&
    Math.abs(headingDiff) <= CLOSE_TOLERANCE.heading &&
    Math.abs(heightDiff) <= CLOSE_TOLERANCE.height;
  return { closed, offset, headingDiff, heightDiff };
}

function computeStats(track: Track, pieces: PieceLayout[]): TrackStats {
  let totalLength = 0;
  let centerlineLength = 0;
  let estimatedPieces = 0;
  let challengeCount = 0;
  let maxHeight = 0;
  let bounds: Bounds | undefined;

  for (const p of pieces) {
    const def = p.def;
    if (!def) continue;
    totalLength += def.lapLength;
    centerlineLength += def.length;
    if (def.source === "estimate") estimatedPieces += 1;
    if (def.challenge) challengeCount += 1;
    for (const s of p.samples.centerline) maxHeight = Math.max(maxHeight, s.z);
    bounds = union(bounds, p.bounds);
  }

  // 没有可识别的模块时，至少给出一个赛道宽度的场地
  const width = TRACK_WIDTH[track.rails];
  const final = bounds ?? { minX: -width / 2, maxX: width / 2, minY: -width / 2, maxY: width / 2 };

  return {
    pieceCount: track.pieces.length,
    totalLength: round(totalLength),
    centerlineLength: round(centerlineLength),
    estimatedPieces,
    challengeCount,
    maxHeight: round(maxHeight),
    footprint: { w: round(final.maxX - final.minX), h: round(final.maxY - final.minY) },
    bounds: final,
  };
}

function boundsOf(points: Point[]): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

function union(a: Bounds | undefined, b: Bounds): Bounds {
  if (!a) return b;
  return {
    minX: Math.min(a.minX, b.minX),
    maxX: Math.max(a.maxX, b.maxX),
    minY: Math.min(a.minY, b.minY),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
