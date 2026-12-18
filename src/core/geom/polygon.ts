import type { Point } from "./sample";

/** 导入或外部传入的几何顶点可能缺失或为原始值；只有有限坐标才能可靠参与几何计算。 */
function isValidPoint(value: Point | null | undefined): value is Point {
  return Boolean(value) && Number.isFinite(value!.x) && Number.isFinite(value!.y);
}

function hasUnsafeIntegerCoordinate(...values: number[]): boolean {
  return values.some((value) => Number.isInteger(value) && Math.abs(value) > Number.MAX_SAFE_INTEGER);
}

function rayCrossesNormalized(a: Point, b: Point, p: Point): boolean {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const scale = Math.max(Math.abs(abx), Math.abs(aby), Math.abs(apx), Math.abs(apy), 1);
  const nbx = abx / scale;
  const nby = aby / scale;
  const npx = apx / scale;
  const npy = apy / scale;
  return nbx * npy - nby * npx > 0;
}

function rayCrossesUnstable(a: Point, b: Point, p: Point): boolean {
  if ((a.y > p.y) === (b.y > p.y)) return false;
  return rayCrossesNormalized(a, b, p);
}

/**
 * 平面多边形的工具函数。多边形用顶点数组表示，首尾不重复。
 */

/** 射线法判断点是否在多边形内部 */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  // 非有限坐标（导入数据或非法几何）会让射线法的交点计算得到 NaN，
  // 比较结果不稳定，可能把远处模块误判为命中；与折线距离判定保持一致直接返回 false。
  if (!isValidPoint(p)) return false;
  // 多边形容器可能来自缓存或未净化的导入布局；缺失 length 会让循环抛 TypeError。
  if (!Array.isArray(polygon)) return false;
  let inside = false;
  const useExact = isValidPoint(p) && (hasUnsafeIntegerCoordinate(p.x, p.y)
    || polygon.some((vertex) => isValidPoint(vertex)
      && hasUnsafeIntegerCoordinate(vertex.x, vertex.y)));
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!isValidPoint(a) || !isValidPoint(b)) return false;
    if (useExact) {
      if (rayCrossesUnstable(a, b, p)) inside = !inside;
      continue;
    }
    if ((a.y > p.y !== b.y > p.y)
      && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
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
  if (Number.isFinite(out.x) && Number.isFinite(out.y)) return;
  // 端点坐标虽有限，极大正负值相减/平方会让差值与投影溢出成 NaN；
  // 在归一化坐标系里重算投影，避免 NaN 进入 Math.min 污染整条折线的距离判定。
  const scale = Math.max(
    Math.abs(a.x), Math.abs(a.y), Math.abs(b.x), Math.abs(b.y),
    Math.abs(p.x), Math.abs(p.y), 1,
  );
  const ax = a.x / scale;
  const ay = a.y / scale;
  const bx = b.x / scale;
  const by = b.y / scale;
  const px = p.x / scale;
  const py = p.y / scale;
  const ndx = bx - ax;
  const ndy = by - ay;
  const nLengthSq = ndx * ndx + ndy * ndy;
  const nt = nLengthSq === 0
    ? 0
    : Math.max(0, Math.min(1, ((px - ax) * ndx + (py - ay) * ndy) / nLengthSq));
  out.x = (ax + ndx * nt) * scale;
  out.y = (ay + ndy * nt) * scale;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  // 导入数据或非法定向可能把端点写成 NaN/Infinity。与其它几何距离保持一致，
  // 无法可靠计算时返回无穷远，避免 NaN 进入 Math.min 后污染整条折线的距离。
  if (!isValidPoint(p) || !isValidPoint(a) || !isValidPoint(b)) return Infinity;
  const closest = { x: 0, y: 0 };
  projectOnSegment(p, a, b, closest);
  return Math.hypot(p.x - closest.x, p.y - closest.y);
}

/** 点到折线的最近距离 */
export function distanceToPolyline(p: Point, line: Point[]): number {
  // 折线容器可能来自损坏的缓存；无法逐段计算时按无穷远处理。
  if (!Array.isArray(line)) return Infinity;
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
  if (!isValidPoint(p) || !Number.isFinite(range)) return false;
  if (!Array.isArray(line)) return false;
  const rangeSq = range * range;
  // 极大范围平方会溢出成 Infinity，此时 offset² 也可能溢出；Infinity <= Infinity
  // 会把远超范围的点误判为命中。改用不溢出的 hypot 逐段比较。
  const overflowProne = !Number.isFinite(rangeSq);
  const closest = { x: 0, y: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    if (!isValidPoint(a) || !isValidPoint(b)) continue;
    projectOnSegment(p, a, b, closest);
    const offsetX = p.x - closest.x;
    const offsetY = p.y - closest.y;
    if (overflowProne) {
      if (Math.hypot(offsetX, offsetY) <= range) return true;
    } else if (offsetX * offsetX + offsetY * offsetY <= rangeSq) return true;
  }
  return false;
}
