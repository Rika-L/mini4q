/**
 * 路面文字/字母的绘制实现。
 * 难度零件路面上的汉字/字母由字形矩形裁剪到每条车道的参数网格上。
 */
import type { KLPoint } from "./types";
import glyphs from "./data/road-print-glyphs.json";
import { clamp01 } from "@/lib/math";

type Point = KLPoint & { x: number; y: number };
type UV = { t: number; v: number };
type Glyph = [number, number, number, number];

export const ROAD_PRINT_LABELS: Record<string, Array<[string, number]>> = {
  "local-longji": [
    ["缓", 0.18],
    ["陡", 0.82],
  ],
  "local-small-ba": [
    ["A", 0.203125],
    ["B", 0.828125],
  ],
  "local-ab": [
    ["A", 0.203125],
    ["B", 0.828125],
  ],
  "ab-3": [
    ["B", 0.15625],
    ["A", 0.65625],
  ],
};

const GLYPHS = glyphs as unknown as Record<string, Glyph[]>;

/** 按模块 id 取路面标注；限定自有键，避免 __proto__ 等原型链键被误判为有效标注。 */
export function roadPrintLabelsFor(key: string): Array<[string, number]> | undefined {
  return Object.prototype.hasOwnProperty.call(ROAD_PRINT_LABELS, key) ? ROAD_PRINT_LABELS[key] : undefined;
}

/** 字形边界只依赖静态字形表；路印面生成时避免每次对数百个矩形重复 reduce。 */
const glyphBoundsCache = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
function glyphBounds(text: string, glyph: Glyph[]): { x0: number; y0: number; x1: number; y1: number } {
  const cached = glyphBoundsCache.get(text);
  if (cached) return cached;
  let x0 = 1;
  let y0 = 1;
  let x1 = 0;
  let y1 = 0;
  for (let rectIndex = 0; rectIndex < glyph.length; rectIndex++) {
    const rect = glyph[rectIndex]!;
    if (!Array.isArray(rect) || rect.length < 4 || rect.some((value) => !Number.isFinite(value))) continue;
    if (rect[0] < x0) x0 = rect[0]!;
    if (rect[1] < y0) y0 = rect[1]!;
    if (rect[2] > x1) x1 = rect[2]!;
    if (rect[3] > y1) y1 = rect[3]!;
  }
  const bounds = { x0, y0, x1, y1 };
  glyphBoundsCache.set(text, bounds);
  return bounds;
}

/** 按 u/v 裁剪字形：按 u/v 的阈值裁剪字形多边形 */
function clipAxis(polygon: UV[], axis: "t" | "v", limit: number, keepGreater: boolean): UV[] {
  const result: UV[] = [];
  for (let index = 0; index < polygon.length; index++) {
    const current = polygon[index]!;
    const next = polygon[(index + 1) % polygon.length]!;
    const currentInside = keepGreater ? current[axis] >= limit : current[axis] <= limit;
    const nextInside = keepGreater ? next[axis] >= limit : next[axis] <= limit;
    if (currentInside) result.push(current);
    if (currentInside !== nextInside) {
      const ratio = (limit - current[axis]) / (next[axis] - current[axis]);
      result.push({
        t: current.t + (next.t - current.t) * ratio,
        v: current.v + (next.v - current.v) * ratio,
      });
    }
  }
  return result;
}

export function roadPrintFaces(
  key: string,
  meshes: Array<{ left: Point[]; right: Point[] }>,
  mode = "2d",
): Array<{ text: string; laneIndex: number; color: string; points: Point[] }> {
  const labels = roadPrintLabelsFor(key);
  // 网格来自布局/导入数据；非数组容器或缺失车道点会让字符裁剪抛错中断场景构建。
  if (!labels || !Array.isArray(meshes) || meshes.length === 0) return [];
  const first = meshes[0];
  const lastMesh = meshes[meshes.length - 1];
  if (!first || !lastMesh || !Array.isArray(first.left) || first.left.length < 2 || !Array.isArray(lastMesh.right)) return [];

  const last = meshes[0]!.left.length - 1;
  if (last < 1) return [];

  // 每条车道的 left/right 必须覆盖与主网格相同的采样段数，否则插值读到 undefined 抛错。
  for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
    const mesh = meshes[meshIndex]!;
    if (!mesh || !Array.isArray(mesh.left) || !Array.isArray(mesh.right)) return [];
    if (mesh.left.length <= last || mesh.right.length <= last) return [];
    for (let pointIndex = 0; pointIndex <= last; pointIndex++) {
      const left = mesh.left[pointIndex]!;
      const right = mesh.right[pointIndex]!;
      if (!left || !right || !Number.isFinite(left.x) || !Number.isFinite(left.y) || !Number.isFinite(right.x) || !Number.isFinite(right.y)) return [];
    }
  }

  const origin = meshes[0]!.left[0]!;
  const end = meshes[0]!.left[last]!;
  const forwardLength = Math.hypot(end.x - origin.x, end.y - origin.y);
  const sideEnd = meshes[meshes.length - 1]!.right[0]!;
  const sideLength = Math.hypot(sideEnd.x - origin.x, sideEnd.y - origin.y);
  if (!forwardLength || !sideLength) return [];

  const px = (end.x - origin.x) / forwardLength;
  const py = (end.y - origin.y) / forwardLength;
  const gx = (sideEnd.x - origin.x) / sideLength;
  const gy = (sideEnd.y - origin.y) / sideLength;
  const halfWidth = 0.46 * sideLength;

  const sample = (t: number, v: number): Point => {
    const along = clamp01(t);
    const across = clamp01(v);
    const segment = Math.min(last - 1, Math.floor(along * last));
    const segmentT = along * last - segment;
    const lane = Math.min(meshes.length - 1, Math.floor(across * meshes.length));
    const laneT = across * meshes.length - lane;

    const laneMeshes = meshes[lane]!;
    const leftA = laneMeshes.left[segment]!;
    const leftB = laneMeshes.left[segment + 1]!;
    const leftX = leftA.x + (leftB.x - leftA.x) * segmentT;
    const leftY = leftA.y + (leftB.y - leftA.y) * segmentT;
    const leftZ = (leftA.z || 0) + ((leftB.z || 0) - (leftA.z || 0)) * segmentT;
    const rightA = laneMeshes.right[segment]!;
    const rightB = laneMeshes.right[segment + 1]!;
    const rightX = rightA.x + (rightB.x - rightA.x) * segmentT;
    const rightY = rightA.y + (rightB.y - rightA.y) * segmentT;
    const rightZ = (rightA.z || 0) + ((rightB.z || 0) - (rightA.z || 0)) * segmentT;
    return {
      x: leftX + (rightX - leftX) * laneT,
      y: leftY + (rightY - leftY) * laneT,
      z: leftZ + (rightZ - leftZ) * laneT,
    };
  };

  const result: Array<{ text: string; laneIndex: number; color: string; points: Point[] }> = [];
  const meshCount = meshes.length;

  for (let labelIndex = 0; labelIndex < labels.length; labelIndex++) {
    const [text, labelPosition] = labels[labelIndex]!;
    const glyph = GLYPHS[text];
    if (!glyph?.length) continue;
    const position = mode === "3d" && (key === "local-ab" || key === "local-small-ba") && text === "B" ? 51 / 96 : labelPosition;

    const bounds = glyphBounds(text, glyph);
    const cornerAt = (x: number, y: number) => (((x - 0.5) * px + (y - 0.5) * py) * halfWidth) / forwardLength;
    const c00 = cornerAt(bounds.x0, bounds.y0);
    const c10 = cornerAt(bounds.x1, bounds.y0);
    const c11 = cornerAt(bounds.x1, bounds.y1);
    const c01 = cornerAt(bounds.x0, bounds.y1);
    const minCorner = Math.min(c00, c10, c11, c01);
    const maxCorner = Math.max(c00, c10, c11, c01);
    const offset = Math.max(
      -minCorner,
      Math.min(1 - maxCorner, position),
    );
    const pointAt = (x: number, y: number): UV => ({
      t: offset + (((x - 0.5) * px + (y - 0.5) * py) * halfWidth) / forwardLength,
      v: 0.5 + (((x - 0.5) * gx + (y - 0.5) * gy) * halfWidth) / sideLength,
    });

    for (let rectIndex = 0; rectIndex < glyph.length; rectIndex++) {
      const rect = glyph[rectIndex]!;
      if (!Array.isArray(rect) || rect.length < 4 || rect.some((value) => !Number.isFinite(value))) continue;
      const outline: UV[] = [
        pointAt(rect[0], rect[1]),
        pointAt(rect[2], rect[1]),
        pointAt(rect[2], rect[3]),
        pointAt(rect[0], rect[3]),
      ];
      const minT = Math.min(outline[0]!.t, outline[1]!.t, outline[2]!.t, outline[3]!.t);
      const maxT = Math.max(outline[0]!.t, outline[1]!.t, outline[2]!.t, outline[3]!.t);
      const minV = Math.min(outline[0]!.v, outline[1]!.v, outline[2]!.v, outline[3]!.v);
      const maxV = Math.max(outline[0]!.v, outline[1]!.v, outline[2]!.v, outline[3]!.v);

      const fromSegment = Math.max(0, Math.floor(minT * last));
      const toSegment = Math.min(last, Math.ceil(maxT * last));
    const fromLane = Math.max(0, Math.floor(minV * meshCount));
    const toLane = Math.min(meshCount, Math.ceil(maxV * meshCount));

      for (let segment = fromSegment; segment < toSegment; segment++) {
        const alongBand = clipAxis(
          clipAxis(outline, "t", segment / last, true),
          "t",
          (segment + 1) / last,
          false,
        );
        for (let lane = fromLane; lane < toLane; lane++) {
          const cell = clipAxis(
            clipAxis(alongBand, "v", lane / meshCount, true),
            "v",
            (lane + 1) / meshCount,
            false,
          );
          if (cell.length > 2) {
            const points: Point[] = new Array(cell.length);
            for (let index = 0; index < cell.length; index++) {
              const point = cell[index]!;
              points[index] = sample(point.t, point.v);
            }
            result.push({
              text,
              laneIndex: lane,
              color: "rgba(255,255,255,0.5)",
              points,
            });
          }
        }
      }
    }
  }

  return result;
}
