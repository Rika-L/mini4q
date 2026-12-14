import { pointInPolygon, withinPolylineDistance } from "./polygon";
import type { PieceLayout, TrackLayout } from "./layout";
import type { Point } from "./sample";

/**
 * 拾取：找出画布上某个世界坐标点落在哪个模块上。
 * 后画的模块排在前面，重叠时优先返回序列中靠后的模块。
 */

export interface PickOptions {
  /** 容差（厘米）：点落在赛道边缘外这段距离内仍然算命中，方便手指点击 */
  tolerance?: number;
}

const DEFAULT_TOLERANCE = 4;

export function pickPiece(layout: TrackLayout, point: Point, options: PickOptions = {}): PieceLayout | null {
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const half = layout.trackWidth / 2;
  const pieces = layout.pieces;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    if (!piece.def || piece.samples.outline.length === 0) continue;
    if (pointInPolygon(point, piece.samples.outline)) return piece;
    if (tolerance > 0 && withinPolylineDistance(point, piece.samples.centerline, half + tolerance)) return piece;
  }
  return null;
}
