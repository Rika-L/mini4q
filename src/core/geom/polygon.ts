import type { Point } from "./sample";

/**
 * 平面多边形的工具函数。多边形用顶点数组表示，首尾不重复。
 */

/** 射线法判断点是否在多边形内部 */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** 点到一条线段的最近距离 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  const closestX = a.x + dx * t;
  const closestY = a.y + dy * t;
  return Math.hypot(p.x - closestX, p.y - closestY);
}

/** 点到折线的最近距离 */
export function distanceToPolyline(p: Point, line: Point[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    best = Math.min(best, distanceToSegment(p, line[i], line[i + 1]));
  }
  return best;
}

/**
 * 点到折线的距离是否不超过 range。调用方只与阈值比较，
 * 因此用平方距离逐段提前返回，省去每段的开方与中间点计算。
 */
export function withinPolylineDistance(p: Point, line: Point[], range: number): boolean {
  if (range < 0) return false;
  const rangeSq = range * range;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
    const offsetX = p.x - (a.x + dx * t);
    const offsetY = p.y - (a.y + dy * t);
    if (offsetX * offsetX + offsetY * offsetY <= rangeSq) return true;
  }
  return false;
}
