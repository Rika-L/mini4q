import type { KLVisualScene } from "@/jiangmen/types";
import { PITCH, SCENE_BACKGROUND, YAW, createProjector, fitProjection, type Projected } from "./isometric";
import { buildVisualGeometry, type VisualMeshBuffer } from "./visual-geometry";

/** 与详情页 3D 预览初始相机一致的固定视角（方位 π/5、俯角 π/6），世界坐标 y 向上 */
const project = createProjector(YAW, PITCH);

/** 线性 RGB → sRGB 字节，与 geometry.ts 的 colorChannels 互逆 */
function linearToSrgbByte(value: number): number {
  const linear = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const srgb = linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, srgb)) * 255);
}

/**
 * 顶点色的线性值来自很小的调色板，三个顶点求平均后不同取值仍然有限；
 * Math.pow 每个三角面执行一次会随面数线性增长。按精确线性值缓存 sRGB 字节，
 * 相同输入一定得到相同输出，渲染结果不变。
 */
const SRGB_BYTE_CACHE_LIMIT = 4096;
const srgbByteCache = new Map<number, number>();
export function cachedLinearToSrgbByte(value: number): number {
  const linear = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const cached = srgbByteCache.get(linear);
  if (cached !== undefined) return cached;
  const byte = linearToSrgbByte(linear);
  if (srgbByteCache.size >= SRGB_BYTE_CACHE_LIMIT) {
    const oldest = srgbByteCache.keys().next().value;
    if (oldest !== undefined) srgbByteCache.delete(oldest);
  }
  srgbByteCache.set(linear, byte);
  return byte;
}

/** 同色三角面共享同一个字符串对象，避免逐面拼接 rgb()/rgba() 文本。 */
const COLOR_STRING_CACHE_LIMIT = 4096;
const colorStringCache = new Map<string, string>();
function internColorString(key: string): string {
  const cached = colorStringCache.get(key);
  if (cached !== undefined) return cached;
  if (colorStringCache.size >= COLOR_STRING_CACHE_LIMIT) {
    const oldest = colorStringCache.keys().next().value;
    if (oldest !== undefined) colorStringCache.delete(oldest);
  }
  colorStringCache.set(key, key);
  return key;
}

interface VisualTriangle {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx: number;
  cy: number;
  depth: number;
  color: string;
  transparent: boolean;
  transparentRank: number;
  renderOrder: number;
}

/** 把顶点色三角网格展开为带投影坐标的三角形列表，投影点同时用于统一取景 */
type TriangleCollection = {
  triangles: VisualTriangle[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
};
function collectTriangles(meshes: readonly VisualMeshBuffer[]): TriangleCollection {
  const triangles: VisualTriangle[] = [];
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const scratchPoint: [number, number, number] = [0, 0, 0];
  for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
    const mesh = meshes[meshIndex]!;
    const { positions, colors, indices, transparent } = mesh;
    const opacity = mesh.opacity ?? 0.55;
    const vertexCount = positions.length / 3;
    const projected: Projected[] = new Array(vertexCount);
    for (let index = 0; index < positions.length; index += 3) {
      scratchPoint[0] = positions[index]!;
      scratchPoint[1] = positions[index + 1]!;
      scratchPoint[2] = positions[index + 2]!;
      const point = project(scratchPoint);
      projected[index / 3] = point;
      if (point.x < bounds.minX) bounds.minX = point.x;
      if (point.x > bounds.maxX) bounds.maxX = point.x;
      if (point.y < bounds.minY) bounds.minY = point.y;
      if (point.y > bounds.maxY) bounds.maxY = point.y;
    }
    for (let index = 0; index + 2 < indices.length; index += 3) {
      const ia = indices[index]!;
      const ib = indices[index + 1]!;
      const ic = indices[index + 2]!;
      if (ia >= vertexCount || ib >= vertexCount || ic >= vertexCount) continue;
      const a = projected[ia];
      const b = projected[ib];
      const c = projected[ic];
      if (!a || !b || !c) continue;
      if (
        !Number.isFinite(a.x) || !Number.isFinite(a.y) ||
        !Number.isFinite(b.x) || !Number.isFinite(b.y) ||
        !Number.isFinite(c.x) || !Number.isFinite(c.y)
      ) continue;
      const red = cachedLinearToSrgbByte((colors[ia * 3]! + colors[ib * 3]! + colors[ic * 3]!) / 3);
      const green = cachedLinearToSrgbByte((colors[ia * 3 + 1]! + colors[ib * 3 + 1]! + colors[ic * 3 + 1]!) / 3);
      const blue = cachedLinearToSrgbByte((colors[ia * 3 + 2]! + colors[ib * 3 + 2]! + colors[ic * 3 + 2]!) / 3);
      const color = transparent
        ? internColorString(`rgba(${red}, ${green}, ${blue}, ${opacity})`)
        : internColorString(`rgb(${red}, ${green}, ${blue})`);
      triangles.push({
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        cx: c.x,
        cy: c.y,
        depth: (a.depth + b.depth + c.depth) / 3,
        color,
        transparent: !!transparent,
        transparentRank: transparent ? 1 : 0,
        renderOrder: mesh.renderOrder ?? 0,
      });
    }
  }
  const result = { triangles, bounds };
  return result;
}

/** 同批网格按固定顺序绘制；draw 不能直接给缓存数组排序，否则共享缓存会被就地改写。 */
function sortedTriangles(triangles: VisualTriangle[]): VisualTriangle[] {
  let sorted = drawOrderCache.get(triangles);
  if (!sorted) {
    sorted = triangles.slice().sort(
      (a, b) => a.transparentRank - b.transparentRank || a.renderOrder - b.renderOrder || a.depth - b.depth,
    );
    drawOrderCache.set(triangles, sorted);
  }
  return sorted;
}

const drawOrderCache = new WeakMap<VisualTriangle[], VisualTriangle[]>();

const renderCacheByScene = new WeakMap<KLVisualScene, {
  geometry: ReturnType<typeof buildVisualGeometry>;
  triangles: TriangleCollection | null;
}>();

/**
 * 图鉴卡片用的静态 3D 缩略图：与江门 Canvas / 详情页 three.js 共用 buildVisualGeometry 的场景几何，
 * 但只用 Canvas 2D 的固定正交投影绘制，不创建 WebGL 上下文。
 * 返回是否画出了实际内容（背景始终会填充）。
 */
export function drawVisualIsometric(
  ctx: CanvasRenderingContext2D,
  scene: KLVisualScene,
  width: number,
  height: number,
  dpr: number,
): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(dpr)) return false;
  if (width <= 0 || height <= 0 || dpr <= 0) return false;
  // 场景可能来自损坏的导入数据；非对象既不能作为 WeakMap 键，也会让几何构建抛错。
  if (!scene || typeof scene !== "object") return false;

  let renderCache = renderCacheByScene.get(scene);
  if (!renderCache) {
    renderCache = { geometry: buildVisualGeometry(scene), triangles: null };
    renderCacheByScene.set(scene, renderCache);
  }
  const { meshes, bounds } = renderCache.geometry;
  if (meshes.length === 0) return false;
  if (
    !Number.isFinite(bounds.minX) || !Number.isFinite(bounds.maxX) ||
    !Number.isFinite(bounds.minY) || !Number.isFinite(bounds.maxY) ||
    !Number.isFinite(bounds.minZ) || !Number.isFinite(bounds.maxZ) ||
    bounds.minX > bounds.maxX ||
    bounds.minY > bounds.maxY ||
    bounds.minZ > bounds.maxZ
  ) {
    return false;
  }

  const trianglesResult = renderCache.triangles ?? (renderCache.triangles = collectTriangles(meshes));
  const { triangles, bounds: projectionBounds } = trianglesResult;
  if (triangles.length === 0) return false;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = SCENE_BACKGROUND;
  ctx.fillRect(0, 0, width, height);

  const fit = fitProjection(null, width, height, 10, projectionBounds);
  const fitScale = fit.scale;
  const fitOffsetX = fit.offsetX;
  const fitOffsetY = fit.offsetY;
  // 画家算法：远三角形先画；透明的 drop-face 统一留到最后叠加
  const ordered = sortedTriangles(triangles);

  // 连续同色三角形合并到单个 path，减少 beginPath/fill 的 canvas 调用次数；
  // 同色填充的叠加结果与逐个填充一致（默认 nonzero winding）。
  let batchColor: string | null = null;
  for (let triangleIndex = 0; triangleIndex < ordered.length; triangleIndex++) {
    const triangle = ordered[triangleIndex]!;
    // 透明面逐个 fill 以保留重叠处的 alpha 叠加；仅不透明面可合并 path。
    if (triangle.transparent) {
      if (batchColor !== null) { ctx.fill(); batchColor = null; }
      ctx.beginPath();
      ctx.moveTo(triangle.ax * fitScale + fitOffsetX, triangle.ay * fitScale + fitOffsetY);
      ctx.lineTo(triangle.bx * fitScale + fitOffsetX, triangle.by * fitScale + fitOffsetY);
      ctx.lineTo(triangle.cx * fitScale + fitOffsetX, triangle.cy * fitScale + fitOffsetY);
      ctx.closePath();
      ctx.fillStyle = triangle.color;
      ctx.fill();
      continue;
    }
    if (triangle.color !== batchColor) {
      if (batchColor !== null) ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = triangle.color;
      batchColor = triangle.color;
    }
    ctx.moveTo(triangle.ax * fitScale + fitOffsetX, triangle.ay * fitScale + fitOffsetY);
    ctx.lineTo(triangle.bx * fitScale + fitOffsetX, triangle.by * fitScale + fitOffsetY);
    ctx.lineTo(triangle.cx * fitScale + fitOffsetX, triangle.cy * fitScale + fitOffsetY);
    ctx.closePath();
  }
  if (batchColor !== null) ctx.fill();
  return true;
}
