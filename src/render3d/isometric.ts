import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, type Face, type MeshColorMode } from "./geometry";

/**
 * 图鉴用的轻量 3D 缩略图。
 *
 * 完整 3D 预览走 React Three Fiber，但列表里同时放几十个 WebGL 画布不现实。
 * 这里复用 `buildTrackFaces` 生成的同一份「面」（路面、矮墙、墙顶线、底座、支柱），
 * 用固定视角的轴测投影按远近排序画到 2D 画布上，缩略图与 3D 预览的建模因此完全一致。
 * 编辑器的「固定视角」预览（`fixed-view.ts`）复用这里的投影与排序。
 */

type Vec3 = [number, number, number];

/** 3D 预览背景色（深蓝），Canvas 与 three.js 两种画法共用 */
export const SCENE_BACKGROUND = "#101b2b";

/** 默认视角：方位 36°、俯角 30°，与 3D 预览的初始相机一致 */
export const YAW = Math.PI / 5;
export const PITCH = Math.PI / 6;
/** Per-point depth clamp keeps finite extreme coordinates ordered without overflowing the mean. */
const MAX_FACE_POINT_DEPTH = Number.MAX_VALUE / 1024;

/** 投影后的点：x、y 是屏幕坐标（未经缩放和平移），depth 越大离观察者越近 */
export interface Projected {
  x: number;
  y: number;
  depth: number;
}

export interface Projector {
  (point: Vec3): Projected;
  write(point: Vec3, out: Projected): Projected;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** 建立一个正交投影：屏幕向右沿 right，屏幕向下为 up 的反方向，视线沿 view 指向观察者 */
export function createProjector(yaw: number = YAW, pitch: number = PITCH): Projector {
  // 视角可能来自导入配置或调试面板；非有限值会让基向量变成 NaN，绕过多边形守卫并污染取景缓存。
  // 超大有限值虽然有限，但三角函数参数归约会漂移甚至返回 NaN；先按周期归一到
  // (-π, π]，既保持视角语义不变，也让后续投影稳定。
  const safeYaw = Number.isFinite(yaw) ? wrapAngle(yaw) : YAW;
  const safePitch = Number.isFinite(pitch) ? wrapAngle(pitch) : PITCH;
  const right: Vec3 = [Math.cos(safeYaw), 0, -Math.sin(safeYaw)];
  const view: Vec3 = [Math.sin(safeYaw) * Math.cos(safePitch), Math.sin(safePitch), Math.cos(safeYaw) * Math.cos(safePitch)];
  // 屏幕向上方向 = 视线方向 × 屏幕右方向
  const up: Vec3 = [
    view[1] * right[2] - view[2] * right[1],
    view[2] * right[0] - view[0] * right[2],
    view[0] * right[1] - view[1] * right[0],
  ];
  const write: WriteProjector = (point, out) => {
    out.x = dot(point, right);
    out.y = -dot(point, up);
    out.depth = dot(point, view);
    return out;
  };
  const projectFn = (point: Vec3): Projected => write(point, { x: 0, y: 0, depth: 0 });
  projectFn.write = write;
  return projectFn;
}

function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  const wrapped = angle % turn;
  return wrapped > Math.PI ? wrapped - turn : wrapped < -Math.PI ? wrapped + turn : wrapped;
}

type WriteProjector = (point: Vec3, out: Projected) => Projected;

const sortProjectedScratch: Projected = { x: 0, y: 0, depth: 0 };

/** 默认视角的投影 */
export const project: Projector = createProjector();

/** 同一深度附近各类面的绘制顺序：底座和底面先画，墙顶线和标线最后画 */
export const LAYER_BIAS: Record<Face["type"], number> = {
  pillar: -0.006,
  underside: -0.004,
  base: -0.002,
  road: 0,
  wall: 0.002,
  rail: 0.004,
  paint: 0.006,
};

/** 面类型可能来自导入数据；原型链键不能当成层级偏移参与排序。 */
function layerBias(type: string): number {
  return Object.prototype.hasOwnProperty.call(LAYER_BIAS, type) ? LAYER_BIAS[type as Face["type"]]! : 0;
}

function safeProperty(entity: object, property: string): unknown {
  try {
    return (entity as Record<string, unknown>)[property];
  } catch {
    return undefined;
  }
}

/** 画家算法：远的面先画；返回面的索引，按绘制顺序排列 */
export function sortFaces(faces: readonly Face[], projector: Projector = project): number[] {
  const depths = new Float64Array(faces.length);
  for (let index = 0; index < faces.length; index++) {
    const face = faces[index]!;
    if (!face || typeof face !== "object") continue;
    const points: unknown = safeProperty(face, "points");
    if (!Array.isArray(points)) continue;
    let sum = 0;
    let counted = 0;
    for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
      const point = points[pointIndex] as Vec3 | undefined;
      if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) || !Number.isFinite(point[2])) continue;
      const depth = projector.write(point, sortProjectedScratch).depth;
      sum += Math.max(-MAX_FACE_POINT_DEPTH, Math.min(MAX_FACE_POINT_DEPTH, Number.isFinite(depth) ? depth : 0));
      counted++;
    }
    const meanDepth = counted > 0 ? sum / counted : 0;
    const faceType = safeProperty(face, "type");
    depths[index] = Number.isFinite(meanDepth)
      ? meanDepth + layerBias(typeof faceType === "string" ? faceType : "")
      : 0;
  }
  const order: number[] = new Array(faces.length);
  for (let index = 0; index < faces.length; index++) order[index] = index;
  order.sort((a, b) => depths[a]! - depths[b]!);
  return order;
}

export interface Fit {
  /** 投影坐标 → 像素 */
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** 让一组投影点在留出边距后完整落进画布，并水平、垂直居中 */
export function fitProjection(
  points: ReadonlyArray<Pick<Projected, "x" | "y">> | null,
  width: number,
  height: number,
  padding: number,
  bounds?: { minX: number; maxX: number; minY: number; maxY: number },
): Fit {
  // 画布尺寸与边距可能来自异常布局或导入数据；非有限值会让 availableW/H 变 NaN，
  // 进而把 scale/offset 全污染成 NaN，画布整片空白。统一钳到有限非负值。
  const safeWidth = Number.isFinite(width) ? Math.max(0, width) : 0;
  const safeHeight = Number.isFinite(height) ? Math.max(0, height) : 0;
  const safePadding = Number.isFinite(padding) ? Math.max(0, padding) : 0;
  const finiteBounds = bounds
    && Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX)
    && Number.isFinite(bounds.minY) && Number.isFinite(bounds.maxY)
    && bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY;
  let minX: number;
  let maxX: number;
  let minY: number;
  let maxY: number;
  if (finiteBounds && bounds) {
    ({ minX, maxX, minY, maxY } = bounds);
  } else {
    minX = Infinity;
    maxX = -Infinity;
    minY = Infinity;
    maxY = -Infinity;
    const source: readonly (Pick<Projected, "x" | "y"> | undefined)[] = Array.isArray(points) ? points : [];
    for (let pointIndex = 0; pointIndex < source.length; pointIndex++) {
      const point = source[pointIndex]!;
      // 点项可能来自损坏的导入数据；null/非对象项直接跳过，不让取景抛错。
      if (!point || typeof point !== "object") continue;
      if (Number.isFinite(point.x) && point.x < minX) minX = point.x;
      if (Number.isFinite(point.x) && point.x > maxX) maxX = point.x;
      if (Number.isFinite(point.y) && point.y < minY) minY = point.y;
      if (Number.isFinite(point.y) && point.y > maxY) maxY = point.y;
    }
  }
  // 没有可用点（空数组或显式 null）时 min/max 仍是 ±Infinity，按 0 处理，避免 NaN 比例。
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) { minX = 0; maxX = 0; }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) { minY = 0; maxY = 0; }
  const availableW = Math.max(1, safeWidth - safePadding * 2);
  const availableH = Math.max(1, safeHeight - safePadding * 2);
  const rawBoundsW = maxX - minX;
  const rawBoundsH = maxY - minY;
  const boundsW = Number.isFinite(rawBoundsW) ? Math.max(0.001, rawBoundsW) : Number.MAX_VALUE;
  const boundsH = Number.isFinite(rawBoundsH) ? Math.max(0.001, rawBoundsH) : Number.MAX_VALUE;
  const scale = Math.min(availableW / boundsW, availableH / boundsH);
  return {
    scale,
    offsetX: safePadding + (availableW - boundsW * scale) / 2 - minX * scale,
    offsetY: safePadding + (availableH - boundsH * scale) / 2 - minY * scale,
  };
}

/** 把已投影的多边形追加到当前 path；任一点非有限则整面跳过，避免污染画布路径。 */
export function appendProjectedPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly Projected[],
  scale: number,
  offsetX: number,
  offsetY: number,
): boolean {
  // 点数组可能来自损坏的导入数据；非数组或空数组都不写入画布路径。
  if (!Array.isArray(points) || points.length === 0) return false;
  for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
    const point = points[pointIndex]!;
    if (!point || typeof point !== "object" || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
  }
  ctx.moveTo(points[0]!.x * scale + offsetX, points[0]!.y * scale + offsetY);
  for (let pointIndex = 1; pointIndex < points.length; pointIndex++) {
    const point = points[pointIndex]!;
    ctx.lineTo(point.x * scale + offsetX, point.y * scale + offsetY);
  }
  ctx.closePath();
  return true;
}

/** 把一个零件的立体结构画到 2D 画布，返回是否画出了内容 */
export function drawPieceIsometric(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  width: number,
  height: number,
  dpr: number,
  mode: MeshColorMode = "height",
): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(dpr)) return false;
  if (width <= 0 || height <= 0 || dpr <= 0) return false;
  // 布局可能来自损坏的导入数据；非对象既不能作为 WeakMap 键，也会让面构建抛错。
  if (!layout || typeof layout !== "object" || !Array.isArray(layout.pieces)) return false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = SCENE_BACKGROUND;
  ctx.fillRect(0, 0, width, height);

  const faces = buildTrackFaces(layout, mode).faces;
  if (faces.length === 0) return false;

  let cached = isometricCache.get(faces);
  if (!cached) {
    const mapped: Projected[][] = new Array(faces.length);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
      const face = faces[faceIndex]!;
      const points: Projected[] = new Array(face.points.length);
      for (let pointIndex = 0; pointIndex < face.points.length; pointIndex++) {
        const point = project(face.points[pointIndex]!);
        points[pointIndex] = point;
        if (point.x < minX) minX = point.x;
        if (point.x > maxX) maxX = point.x;
        if (point.y < minY) minY = point.y;
        if (point.y > maxY) maxY = point.y;
      }
      mapped[faceIndex] = points;
    }
    cached = { projected: mapped, order: sortFaces(faces), minX, maxX, minY, maxY };
    isometricCache.set(faces, cached);
  }
  const { projected, order } = cached;
  const padding = 12;
  // 与 visual-isometric 共用同一套取景口径，避免两处公式漂移。
  const { scale, offsetX, offsetY } = fitProjection(null, width, height, padding, {
    minX: cached.minX, maxX: cached.maxX, minY: cached.minY, maxY: cached.maxY,
  });

  // 连续同色面合并到单个 path，减少画布调用；面颜色均为不透明 hex，叠加结果一致。
  let batchColor: string | null = null;
  for (let orderIndex = 0; orderIndex < order.length; orderIndex++) {
    const index = order[orderIndex]!;
    const color = faces[index]!.color;
    const points = projected[index]!;
    // 非有限投影点既不能入当前 path，也不能先切换 batchColor 丢掉已累积的可见面。
    if (!points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) continue;
    if (color !== batchColor) {
      if (batchColor !== null) ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = color;
      batchColor = color;
    }
    appendProjectedPolygon(ctx, points, scale, offsetX, offsetY);
  }
  if (batchColor !== null) ctx.fill();
  return true;
}

/** 图鉴卡片在尺寸变化时会重绘；投影与排序只依赖面集合，按 faces 数组弱引用缓存。 */
const isometricCache = new WeakMap<Face[], {
  projected: Projected[][];
  order: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}>();
