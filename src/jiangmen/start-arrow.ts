/**
 * 起跑线箭头的绘制实现。
 * 起跑线箭头由模块入口/出口边界上的 7 个点构成，路面按箭头多边形裁剪。
 */
import type { KLPoint } from "./types";

type Point = KLPoint & { x: number; y: number };

const ARROW_OUTLINE: Array<[number, number]> = [
  [0, 0.34],
  [0.46, 0.34],
  [0.46, 0.05],
  [1, 0.5],
  [0.46, 0.95],
  [0.46, 0.66],
  [0, 0.66],
];

const ARROW_PIECES: Array<Array<[number, number]>> = [
  [
    [0, 0.34],
    [0.46, 0.34],
    [0.46, 0.66],
    [0, 0.66],
  ],
  [
    [0.46, 0.05],
    [1, 0.5],
    [0.46, 0.95],
  ],
];

const finitePoint = (point: Point | undefined): point is Point =>
  !!point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z || 0);

export function startArrow(module: { boundaries: Point[][] }) {
  const boundaries = Array.isArray(module.boundaries) ? module.boundaries : [];
  if (boundaries.length < 2) return { outline: [], pieces: [] };
  const first = boundaries[0];
  const last = boundaries[boundaries.length - 1];
  if (!Array.isArray(first) || !Array.isArray(last) || first.length < 2 || last.length < 1) {
    return { outline: [], pieces: [] };
  }
  const a = first?.[0];
  const b = first?.[first.length - 1];
  const c = last?.[0];
  if (!finitePoint(a) || !finitePoint(b) || !finitePoint(c)) return { outline: [], pieces: [] };
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = (b.z || 0) - (a.z || 0);
  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const acz = (c.z || 0) - (a.z || 0);
  const az = a.z || 0;

  const at = ([t, u]: [number, number]): Point => ({
    x: a.x + t * abx + u * acx,
    y: a.y + t * aby + u * acy,
    z: az + t * abz + u * acz,
  });

  const outline = new Array<Point>(ARROW_OUTLINE.length);
  for (let index = 0; index < ARROW_OUTLINE.length; index++) outline[index] = at(ARROW_OUTLINE[index]!);
  const pieces = new Array<Point[]>(ARROW_PIECES.length);
  for (let index = 0; index < ARROW_PIECES.length; index++) {
    const piece = ARROW_PIECES[index]!;
    const mapped = new Array<Point>(piece.length);
    for (let pointIndex = 0; pointIndex < piece.length; pointIndex++) mapped[pointIndex] = at(piece[pointIndex]!);
    pieces[index] = mapped;
  }
  return { outline, pieces };
}

/** Sutherland–Hodgman 裁剪，保持顶点顺序与插值方式 */
export function clipRoadToArrow(road: Point[], arrow: Point[]): Point[] {
  if (!Array.isArray(arrow) || arrow.length < 3 || !arrow.every(finitePoint)) return [];
  if (!Array.isArray(road) || !road.every(finitePoint)) return [];
  let output = road;
  let winding = 0;
  for (let index = 0; index < arrow.length; index++) {
    const point = arrow[index]!;
    const next = arrow[(index + 1) % arrow.length]!;
    winding += point.x * next.y - next.x * point.y;
  }
  const sign = winding >= 0 ? 1 : -1;

  for (let edge = 0; edge < arrow.length && output.length; edge++) {
    const from = arrow[edge]!;
    const to = arrow[(edge + 1) % arrow.length]!;
    const edgeX = to.x - from.x;
    const edgeY = to.y - from.y;
    const input = output;
    output = [];

    for (let index = 0; index < input.length; index++) {
      const point = input[index]!;
      const previous = input[(index + input.length - 1) % input.length]!;
      const currentSide = sign * (edgeX * (point.y - from.y) - edgeY * (point.x - from.x));
      const previousSide = sign * (edgeX * (previous.y - from.y) - edgeY * (previous.x - from.x));
      if ((currentSide >= 0) !== (previousSide >= 0)) {
        const ratio = previousSide / (previousSide - currentSide);
        output.push({
          x: previous.x + ratio * (point.x - previous.x),
          y: previous.y + ratio * (point.y - previous.y),
          z: (previous.z || 0) + ratio * ((point.z || 0) - (previous.z || 0)),
        });
      }
      if (currentSide >= 0) output.push(point);
    }
  }

  return output.length >= 3 ? output : [];
}
