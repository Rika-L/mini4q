import type { Point } from "./sample";

/**
 * 平面多边形的工具函数。多边形用顶点数组表示，首尾不重复。
 */

/** 射线法判断点是否在多边形内部 */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  // 非有限坐标（导入数据或非法几何）会让射线法的交点计算得到 NaN，
  // 比较结果不稳定，可能把远处模块误判为命中；与折线距离判定保持一致直接返回 false。
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** 点到一条线段的最近距离 */
/**
 * 点 p 在线段 ab 上的投影参数 t∈[0,1]，重合端点的退化线段取 t=0；投影点通过 out 写回，
 * 避免热路径 withinPolylineDistance 为每段分配临时对象。
 */
function projectOnSegment(p: Point, a: Point, b: Point, out: { x: number; y: number }): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  out.x = a.x + dx * t;
  out.y = a.y + dy * t;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  // 导入数据或非法定向可能把端点写成 NaN/Infinity。与其它几何距离保持一致，
  // 无法可靠计算时返回无穷远，避免 NaN 进入 Math.min 后污染整条折线的距离。
  if (
    !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
    !Number.isFinite(a.x) || !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) || !Number.isFinite(b.y)
  ) return Infinity;
  const closest = { x: 0, y: 0 };
  projectOnSegment(p, a, b, closest);
  return Math.hypot(p.x - closest.x, p.y - closest.y);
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
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(range)) return false;
  const rangeSq = range * range;
  const closest = { x: 0, y: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
    projectOnSegment(p, a, b, closest);
    const offsetX = p.x - closest.x;
    const offsetY = p.y - closest.y;
    if (offsetX * offsetX + offsetY * offsetY <= rangeSq) return true;
  }
  return false;
}
