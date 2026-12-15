import type { Bounds, Point } from "@/core/geom";

/**
 * 2D 画布的相机：描述「世界坐标（厘米）→ 屏幕像素」的变换。
 *
 * 与昆仑原生画法一致：世界坐标 y 增大对应屏幕下方（y 向下），不做翻转。
 * 这样 2D 与 Canvas（昆仑 3D 投影）手性一致，非对称零件不会左右颠倒。
 * 这里全是纯函数，方便单元测试；状态保存在 Zustand 里。
 */

export interface Camera {
  /** 缩放比例：每厘米对应的像素数。1 表示 1 米 = 100 像素 */
  scale: number;
  /** 画布中心对应的世界坐标（厘米） */
  x: number;
  y: number;
}

/** 缩放范围：最小约 20 米宽可见，最大约 5 厘米占满屏幕 */
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 20;

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_SCALE;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** 相机中心可能是导入数据中的非有限值；无效时回退到原点，避免画布整片空白。 */
function safeCameraCenter(camera: Camera): Pick<Camera, "x" | "y"> {
  return {
    x: Number.isFinite(camera.x) ? camera.x : 0,
    y: Number.isFinite(camera.y) ? camera.y : 0,
  };
}

/**
 * 让给定的世界范围完整地落在画布内，四周留出边距（像素）。
 * maxScale 限制放大上限，避免只有一个模块时把它放到铺满屏幕。
 */
export function fitCamera(bounds: Bounds, width: number, height: number, padding = 32, maxScale = MAX_SCALE): Camera {
  // 空/非法包围盒（例如所有模块都被过滤掉）会算出 NaN 中心，导致画布全白；回退到原点
  // 包围盒来自导入/持久化数据；缺失或非对象时读取 minX 会抛 TypeError 中断取景。
  const source = bounds && typeof bounds === "object" ? bounds : undefined;
  const finite = !!source && Number.isFinite(source.minX) && Number.isFinite(source.maxX)
    && Number.isFinite(source.minY) && Number.isFinite(source.maxY);
  const w = source && finite ? Math.max(1, source.maxX - source.minX) : 1;
  const h = source && finite ? Math.max(1, source.maxY - source.minY) : 1;
  const safePadding = Number.isFinite(padding) ? Math.max(0, padding) : 0;
  const availableW = Math.max(1, width - safePadding * 2);
  const availableH = Math.max(1, height - safePadding * 2);
  const limit = Number.isFinite(maxScale) ? maxScale : MAX_SCALE;
  return {
    scale: clampScale(Math.min(availableW / w, availableH / h, limit)),
    x: source && finite ? (source.minX + source.maxX) / 2 : 0,
    y: source && finite ? (source.minY + source.maxY) / 2 : 0,
  };
}

export interface ScreenSize {
  width: number;
  height: number;
}

export function worldToScreen(camera: Camera, p: Point, size: ScreenSize, out?: Point): Point {
  const center = safeCameraCenter(camera);
  const scale = clampScale(camera.scale);
  const target = out ?? { x: 0, y: 0 };
  const point = p && typeof p === "object" ? p : undefined;
  const viewport = size && typeof size === "object" ? size : undefined;
  const x = point && Number.isFinite(point.x) ? point.x : center.x;
  const y = point && Number.isFinite(point.y) ? point.y : center.y;
  const width = viewport && Number.isFinite(viewport.width) ? viewport.width : 0;
  const height = viewport && Number.isFinite(viewport.height) ? viewport.height : 0;
  target.x = width / 2 + (x - center.x) * scale;
  target.y = height / 2 + (y - center.y) * scale;
  return target;
}

export function screenToWorld(camera: Camera, p: Point, size: ScreenSize): Point {
  const center = safeCameraCenter(camera);
  const scale = clampScale(camera.scale);
  const point = p && typeof p === "object" ? p : undefined;
  const viewport = size && typeof size === "object" ? size : undefined;
  const width = viewport && Number.isFinite(viewport.width) ? viewport.width : 0;
  const height = viewport && Number.isFinite(viewport.height) ? viewport.height : 0;
  const x = point && Number.isFinite(point.x) ? point.x : width / 2;
  const y = point && Number.isFinite(point.y) ? point.y : height / 2;
  return {
    x: center.x + (x - width / 2) / scale,
    y: center.y + (y - height / 2) / scale,
  };
}

/**
 * 以屏幕上的某一点为中心缩放。
 * 缩放前后，这个屏幕点对应的世界坐标保持不变（滚轮和双指捏合都用它）。
 */
export function zoomCamera(camera: Camera, factor: number, anchor: Point, size: ScreenSize): Camera {
  const center = safeCameraCenter(camera);
  const oldScale = clampScale(camera.scale);
  const scale = clampScale(oldScale * factor);
  // 缩放被上下限钳制时仍要 sanitize 中心：否则损坏相机（如 NaN/Infinity 中心）
  // 会被原样返回，后续绘制拿到非有限中心把整张画布画空。
  if (scale === oldScale) {
    if (center.x === camera.x && center.y === camera.y) return camera;
    return { ...camera, ...center };
  }
  const viewport = size && typeof size === "object" ? size : undefined;
  const width = viewport && Number.isFinite(viewport.width) ? viewport.width : 0;
  const height = viewport && Number.isFinite(viewport.height) ? viewport.height : 0;
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const point = anchor && typeof anchor === "object" ? anchor : undefined;
  const anchorX = point && Number.isFinite(point.x) ? point.x : halfWidth;
  const anchorY = point && Number.isFinite(point.y) ? point.y : halfHeight;
  const beforeX = center.x + (anchorX - halfWidth) / oldScale;
  const beforeY = center.y + (anchorY - halfHeight) / oldScale;
  const afterX = center.x + (anchorX - halfWidth) / scale;
  const afterY = center.y + (anchorY - halfHeight) / scale;
  return { ...camera, scale, x: center.x + beforeX - afterX, y: center.y + beforeY - afterY };
}

/** 拖动画布：内容跟随手指移动 dx、dy 个像素 */
export function panCamera(camera: Camera, dx: number, dy: number): Camera {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return camera;
  const center = safeCameraCenter(camera);
  const scale = clampScale(camera.scale);
  if (scale !== camera.scale) return camera;
  return { ...camera, x: center.x - dx / scale, y: center.y - dy / scale };
}
