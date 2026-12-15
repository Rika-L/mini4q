/**
 * 江门四驱联盟 Canvas 3D 绘制器：严格按原 canvas-renderer.js 的 drawTrack3D 分支逐行移植。
 * 只把极简压缩变量改为可读名称；投影、自动选角、遮挡顺序、路印、标注与断崖文字均保持原写法。
 */
import { drawDifficultyLabels } from "./draw-2d";
import type { KLDrawOptions, KLPoint, KLVisualFace, KLVisualScene } from "./types";

type ScreenPoint = { x: number; y: number };
type ProjectBounds = { minX: number; maxX: number; minY: number; maxY: number };
type Drawable = {
  points: KLPoint[];
  moduleId?: string;
  color?: string;
  paintLayer?: number;
  depthBias?: number;
  strokeEdges?: boolean[];
  type?: string;
};
type CrossingZone = { lower?: string; upper?: string; minX: number; maxX: number; minY: number; maxY: number };

const MIN_ZOOM = 1;
const MAX_ZOOM = 2;
const ZERO_VIEWPORT: ScreenPoint = { x: 0, y: 0 };
const AUTO_YAW_PITCH = Math.PI / 6;
const AUTO_YAW_SIN_PITCH = Math.sin(AUTO_YAW_PITCH);
const AUTO_YAW_COS_PITCH = Math.cos(AUTO_YAW_PITCH);
const AUTO_YAW_ANGLES = new Map<number, { angle: number; cos: number; sin: number }>();
for (let degrees = -85; degrees <= 85; degrees += 5) {
  const angle = (degrees * Math.PI) / 180;
  AUTO_YAW_ANGLES.set(degrees, { angle, cos: Math.cos(angle), sin: Math.sin(angle) });
}

const zOf = (point: KLPoint) => Number(point.z) || 0;

/** 线段拆分只依赖 scene 的 lines 数组；Canvas 视图尺寸/缩放变化会重绘，但无需反复分配这些 Drawable。 */
const segmentsCache = new WeakMap<KLVisualScene, Drawable[]>();
const framingPointsCache = new WeakMap<KLVisualScene, KLPoint[]>();
const drawablesCache = new WeakMap<KLVisualScene, Map<string, Drawable[]>>();
const roadPrintModulesCache = new WeakMap<KLVisualScene, Set<string | undefined>>();
type HighlightFace = { points: KLPoint[]; moduleId?: string; fromModuleId?: string };
const EMPTY_FACES: readonly HighlightFace[] = Object.freeze([]);
const highlightFacesCache = new WeakMap<KLVisualScene, Map<string, HighlightFace[]>>();
const dropFacesCache = new WeakMap<KLVisualScene, KLVisualFace[]>();
/** 高亮去重集合只在单次绘制内使用，跨帧复用避免选中时每次分配。 */
const highlightDrawnScratch = new Set<HighlightFace>();

/** 落差面列表只依赖场景；每帧绘制无需重复扫描全部面。 */
function dropFaces(scene: KLVisualScene): KLVisualFace[] {
  const cached = dropFacesCache.get(scene);
  if (cached) return cached;
  const result: KLVisualFace[] = [];
  const faces = scene.faces || [];
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    if (face.type === "drop-face") result.push(face);
  }
  dropFacesCache.set(scene, result);
  return result;
}

/** 选中高亮只按 moduleId / fromModuleId 取面；索引按场景缓存，避免选中时每帧全量扫描。 */
function highlightFacesByModule(scene: KLVisualScene): Map<string, HighlightFace[]> {
  const cached = highlightFacesCache.get(scene);
  if (cached) return cached;
  const index = new Map<string, HighlightFace[]>();
  const faces = scene.faces || [];
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    const highlightFace = face as HighlightFace;
    const moduleId = highlightFace.moduleId;
    const fromModuleId = highlightFace.fromModuleId;
    if (moduleId) {
      const bucket = index.get(moduleId);
      if (bucket) bucket.push(highlightFace);
      else index.set(moduleId, [highlightFace]);
    }
    if (fromModuleId && fromModuleId !== moduleId) {
      const bucket = index.get(fromModuleId);
      if (bucket) bucket.push(highlightFace);
      else index.set(fromModuleId, [highlightFace]);
    }
  }
  highlightFacesCache.set(scene, index);
  return index;
}
const faceScreenPoints: ScreenPoint[] = [];
const autoYawCache = new WeakMap<KLVisualScene, Map<string, number>>();
const boundsCache = new WeakMap<KLVisualScene, Map<string, ProjectBounds>>();
const ANGLE_CACHE_LIMIT = 8;

/** Map 按插入顺序淘汰最旧条目，避免自由视角连续角度导致缓存无界增长。 */
function cacheAngleEntry<T>(entry: Map<string, T>, key: string, value: T): void {
  entry.set(key, value);
  if (entry.size > ANGLE_CACHE_LIMIT) {
    const oldest = entry.keys().next().value;
    if (oldest !== undefined) entry.delete(oldest);
  }
}

/** 取景边界只依赖场景几何与相机角度；复杂赛道上万点，按角度缓存避免每帧重扫。 */
function projectBounds(scene: KLVisualScene, points: KLPoint[], yaw: number, pitch: number): ProjectBounds {
  const key = `${yaw}:${pitch}`;
  const entry = boundsCache.get(scene);
  const cached = entry?.get(key);
  if (cached) return cached;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const sinYawSinPitch = sinYaw * sinPitch;
  const cosYawSinPitch = cosYaw * sinPitch;
  const bounds: ProjectBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
    const raw = points[pointIndex]!;
    const x = cosYaw * raw.x - sinYaw * raw.y;
    const y = sinYawSinPitch * raw.x + cosYawSinPitch * raw.y - cosPitch * zOf(raw);
    if (x < bounds.minX) bounds.minX = x;
    if (x > bounds.maxX) bounds.maxX = x;
    if (y < bounds.minY) bounds.minY = y;
    if (y > bounds.maxY) bounds.maxY = y;
  }
  const target = entry ?? new Map<string, ProjectBounds>();
  cacheAngleEntry(target, key, bounds);
  if (!entry) boundsCache.set(scene, target);
  return bounds;
}

/** 自动选角只依赖场景几何与画布尺寸；对上万取景点 × 候选角度的扫描按场景缓存。 */
function resolveAutoYaw(scene: KLVisualScene, points: KLPoint[], width: number, height: number): number {
  const key = `${width}:${height}`;
  const entry = autoYawCache.get(scene);
  const cached = entry?.get(key);
  if (cached !== undefined) return cached;
  const yaw0 = Math.PI / 5;
  const padding = scene.moduleCount > 1 ? 1 : 16;
  let best = -Infinity;
  let yaw = yaw0;
  for (let degrees = -85; degrees <= 85; degrees += 5) {
    if (Math.abs(degrees) < 25 || Math.abs(degrees) > 70) continue;
    const { angle, cos, sin } = AUTO_YAW_ANGLES.get(degrees)!;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      const x = cos * point.x - sin * point.y;
      const y = (sin * point.x + cos * point.y) * AUTO_YAW_SIN_PITCH - AUTO_YAW_COS_PITCH * zOf(point);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const scale = Math.min((width - 2 * padding) / spanX, (height - 64) / spanY);
    const area = spanX * spanY * scale * scale;
    if (area > best + 1e-6 || (Math.abs(area - best) <= 1e-6 && Math.abs(angle - yaw0) < Math.abs(yaw - yaw0))) {
      best = area;
      yaw = angle;
    }
  }
  const target = entry ?? new Map<string, number>();
  cacheAngleEntry(target, key, yaw);
  if (!entry) autoYawCache.set(scene, target);
  return yaw;
}

/** 取景用的全部点只依赖 scene 的几何数据；自动选角与边界计算只读，不修改点对象。 */
function framingPoints(scene: KLVisualScene): KLPoint[] {
  const cached = framingPointsCache.get(scene);
  if (cached) return cached;
  const points: KLPoint[] = [];
  const appendAll = (source: readonly KLPoint[] | undefined) => {
    if (!source) return;
    for (let index = 0; index < source.length; index++) points.push(source[index]!);
  };
  appendAll(scene.ground);
  const faces = scene.faces || [];
  for (let index = 0; index < faces.length; index++) appendAll(faces[index]!.points);
  const lines = scene.lines || [];
  for (let index = 0; index < lines.length; index++) appendAll(lines[index]!.points);
  const supports = scene.supports || [];
  for (let index = 0; index < supports.length; index++) points.push(supports[index]!.from, supports[index]!.to);
  framingPointsCache.set(scene, points);
  return points;
}

function lineSegments(scene: KLVisualScene): Drawable[] {
  const cached = segmentsCache.get(scene);
  if (cached) return cached;
  const segments: Drawable[] = [];
  const lines = scene.lines || [];
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!;
    for (let index = 1; index < line.points.length; index++) {
      segments.push({
        moduleId: line.moduleId,
        color: line.color || "#ffffff",
        points: [line.points[index - 1]!, line.points[index]!],
        paintLayer: line.paintLayer || 0,
        depthBias: line.depthBias || 0,
        type: line.type,
      });
    }
  }
  segmentsCache.set(scene, segments);
  return segments;
}

/** 路印涉及的模块集合只依赖场景；每帧重绘无需重复构造 Set 与中间数组。 */
function roadPrintModules(scene: KLVisualScene): Set<string | undefined> {
  const cached = roadPrintModulesCache.get(scene);
  if (cached) return cached;
  const modules = new Set<string | undefined>();
  const prints = scene.roadPrints || [];
  for (let index = 0; index < prints.length; index++) modules.add(prints[index]!.moduleId);
  roadPrintModulesCache.set(scene, modules);
  return modules;
}

/** 面拼接、交叉重排、断崖切分与深度排序只依赖场景与相机角度；按 (scene, yaw, pitch) 缓存，避免每帧 O(n log n) 重排上万面。 */
function sortedDrawables(scene: KLVisualScene, yaw: number, pitch: number): Drawable[] {
  const key = `${yaw}:${pitch}`;
  const entry = drawablesCache.get(scene);
  const cached = entry?.get(key);
  if (cached) return cached;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const depthCoefX = sinYaw * cosPitch;
  const depthCoefY = cosYaw * cosPitch;
  const depths = new WeakMap<Drawable, number>();
  const depthOf = (item: Drawable) => {
    const hit = depths.get(item);
    if (hit !== undefined) return hit;
    const points = Array.isArray(item.points) ? item.points : [];
    let total = 0;
    let counted = 0;
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      total += depthCoefX * point.x + depthCoefY * point.y + sinPitch * zOf(point);
      counted++;
    }
    const depthBias = item.depthBias || 0;
    const value = counted ? total / counted + depthBias : depthBias;
    depths.set(item, value);
    return value;
  };
  const faces = [...(scene.faces || []), ...lineSegments(scene)] as Drawable[];
  const ordered = orderCrossingFaces(faces, scene.crossings || []);
  const drawables = splitFacesByCut(ordered, scene.cliffCuts || [], yaw).sort((a, b) => {
    const layerA = a.paintLayer || 0;
    const layerB = b.paintLayer || 0;
    return layerA !== layerB ? layerA - layerB : depthOf(a) - depthOf(b);
  });
  const target = entry ?? new Map<string, Drawable[]>();
  cacheAngleEntry(target, key, drawables);
  if (!entry) drawablesCache.set(scene, target);
  return drawables;
}

/** 原 ee()：缩放 1 时不允许平移，放大后按画布尺寸夹紧 */
function clampPreviewViewport(width: number, height: number, zoom: number, viewport: { x: number; y: number }): ScreenPoint {
  const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(zoom) || MIN_ZOOM));
  if (scale === MIN_ZOOM) return ZERO_VIEWPORT;
  const maxX = (width * (scale - 1)) / 2;
  const maxY = (height * (scale - 1)) / 2;
  // 视口偏移来自交互状态/导入配置；非有限值会让取景中心变成 NaN，整幅画布空白。
  const rawX = Number(viewport?.x);
  const rawY = Number(viewport?.y);
  clampedViewportScratch.x = Number.isFinite(rawX) ? Math.max(-maxX, Math.min(maxX, rawX)) : 0;
  clampedViewportScratch.y = Number.isFinite(rawY) ? Math.max(-maxY, Math.min(maxY, rawY)) : 0;
  return clampedViewportScratch;
}
const clampedViewportScratch: ScreenPoint = { x: 0, y: 0 };

/** 原 te()：跨层交叉区排序，下层模块的面排到上层之前 */
let crossingTouching = new Uint8Array(0);
let crossingBefore: Drawable[] = [];
let crossingRest: Drawable[] = [];
let crossingResultScratch: Drawable[] = [];

function orderCrossingFaces(faces: Drawable[], crossings: unknown[]): Drawable[] {
  let result = faces;
  const zones = crossings || [];
  for (let zoneIndex = 0; zoneIndex < zones.length; zoneIndex++) {
    const raw = zones[zoneIndex];
    const zone = raw as CrossingZone;
    let lowerIndex = -1;
    let upperIndex = -1;
    const zoneMinX = zone.minX - 3;
    const zoneMaxX = zone.maxX + 3;
    const zoneMinY = zone.minY - 3;
    const zoneMaxY = zone.maxY + 3;
    // 每个面是否落在本层交叉区只算一次：上万吨面时避免重复的点级扫描。
    if (crossingTouching.length < result.length) crossingTouching = new Uint8Array(result.length);
    for (let index = 0; index < result.length; index++) {
      const face = result[index]!;
      let touchingThis = false;
      const points = face.points;
      // 面可能来自损坏的场景数据；缺点容器或非有限坐标不能参与交叉判定，
      // 否则读 length/.x 抛错或把 NaN 区域当成有效交叉区。
      if (!Array.isArray(points)) {
        crossingTouching[index] = 0;
        continue;
      }
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
        const point = points[pointIndex]!;
        if (point && Number.isFinite(point.x) && Number.isFinite(point.y)
          && point.x >= zoneMinX && point.x <= zoneMaxX && point.y >= zoneMinY && point.y <= zoneMaxY) {
          touchingThis = true;
          break;
        }
      }
      crossingTouching[index] = touchingThis ? 1 : 0;
      if (!touchingThis) continue;
      if (face.moduleId === zone.lower) lowerIndex = index;
      if (upperIndex < 0 && face.moduleId === zone.upper) upperIndex = index;
    }
    if (lowerIndex < 0 || lowerIndex >= upperIndex) continue;
    const before = crossingBefore;
    const rest = crossingRest;
    before.length = 0;
    rest.length = 0;
    for (let index = 0; index < result.length; index++) {
      const face = result[index]!;
      const touches = crossingTouching[index] === 1;
      if (index < lowerIndex && face.moduleId === zone.upper && touches) before.push(face);
      else rest.push(face);
      if (index === lowerIndex) {
        for (let i = 0; i < before.length; i++) rest.push(before[i]!);
        before.length = 0;
      }
    }
    const next = crossingResultScratch.length >= result.length ? crossingResultScratch : (crossingResultScratch = []);
    next.length = 0;
    for (let index = 0; index < rest.length; index++) next.push(rest[index]!);
    result = next;
    crossingBefore = before;
    crossingRest = rest;
  }
  return result;
}

/** 原 drawTrack3D 内部的断崖切线拆分 */
let cutDistances = new Float64Array(0);

function splitFacesByCut(faces: Drawable[], cuts: KLPoint[], yaw: number): Drawable[] {
  let result = faces;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const cutList = cuts || [];
  for (let cutIndex = 0; cutIndex < cutList.length; cutIndex++) {
    const cut = cutList[cutIndex]!;
    const angle = (cut.heading || 0) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const side = sinYaw * cos + cosYaw * sin;
    if (Math.abs(side) < 1e-8) continue;
    const sign = Math.sign(side);
    const cutX = cut.x;
    const cutY = cut.y;
    const before: Drawable[] = [];
    const on: Drawable[] = [];
    const after: Drawable[] = [];
    const currentFaces = result;
    for (let faceIndex = 0; faceIndex < currentFaces.length; faceIndex++) {
      const face = currentFaces[faceIndex]!;
      const points = face.points;
      if (cutDistances.length < points.length) cutDistances = new Float64Array(points.length);
      let positive = false;
      let negative = false;
      for (let index = 0; index < points.length; index++) {
        const point = points[index]!;
        const value = ((point.x - cutX) * cos + (point.y - cutY) * sin) * sign;
        const distance = Math.abs(value) < 1e-7 ? 0 : value;
        cutDistances[index] = distance;
        if (distance > 0) positive = true;
        else if (distance < 0) negative = true;
      }
      if (!positive && !negative) {
        on.push(face);
        continue;
      }
      if (!positive || !negative) {
        (positive ? after : before).push(face);
        continue;
      }
      const split: KLPoint[][] = [[], []];
      const edges: boolean[][] = [[], []];
      for (let index = 0; index < points.length; index++) {
        const next = (index + 1) % points.length;
        const from = points[index]!;
        const to = points[next]!;
        const fromDistance = cutDistances[index]!;
        const toDistance = cutDistances[next]!;
        const edge = face.strokeEdges?.[index] !== false;
        for (let half = 0; half < 2; half++) {
          if (half === 0 ? fromDistance <= 0 : fromDistance >= 0) {
            split[half]!.push(from);
            edges[half]!.push(edge && !(fromDistance === 0 && (half === 0 ? toDistance > 0 : toDistance < 0)));
          }
        }
        if (fromDistance * toDistance >= 0 || (points.length === 2 && index === 1)) continue;
        const ratio = fromDistance / (fromDistance - toDistance);
        const fromZ = zOf(from);
        const intersection: KLPoint = {
          x: from.x + (to.x - from.x) * ratio,
          y: from.y + (to.y - from.y) * ratio,
          z: fromZ + (zOf(to) - fromZ) * ratio,
        };
        for (let half = 0; half < 2; half++) {
          split[half]!.push(intersection);
          edges[half]!.push(edge && (half === 0 ? toDistance < 0 : toDistance > 0));
        }
      }
      before.push({ ...face, points: split[0]!, strokeEdges: points.length === 2 ? undefined : edges[0] });
      after.push({ ...face, points: split[1]!, strokeEdges: points.length === 2 ? undefined : edges[1] });
    }
    const next: Drawable[] = new Array(before.length + on.length + after.length);
    let cursor = 0;
    for (let index = 0; index < before.length; index++) next[cursor++] = before[index]!;
    for (let index = 0; index < on.length; index++) next[cursor++] = on[index]!;
    for (let index = 0; index < after.length; index++) next[cursor++] = after[index]!;
    result = next;
  }
  return result;
}

/** 原 ae()：投影并绘制一个面或折线 */
function drawFace(
  ctx: CanvasRenderingContext2D,
  points: KLPoint[],
  fill: string | null,
  stroke: string | null,
  strokeEdges: boolean[] | undefined,
  shouldStroke: boolean,
  writeProject: (point: KLPoint, out: ScreenPoint) => void,
): void {
  if (!points || !points.length) return;
  ctx.beginPath();
  const pointCount = points.length;
  while (faceScreenPoints.length < pointCount) faceScreenPoints.push({ x: 0, y: 0 });
  const screen = faceScreenPoints;
  for (let index = 0; index < pointCount; index++) {
    const target = screen[index]!;
    writeProject(points[index]!, target);
    if (index) ctx.lineTo(target.x, target.y);
    else ctx.moveTo(target.x, target.y);
  }
  if (pointCount > 2) {
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (strokeEdges && shouldStroke) {
      ctx.strokeStyle = stroke!;
      ctx.lineWidth = 1.2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (strokeEdges) {
      ctx.beginPath();
      const last = pointCount - 1;
      for (let index = 0; index < pointCount; index++) {
        if (!strokeEdges[index]) continue;
        const from = screen[index]!;
        const to = screen[index === last ? 0 : index + 1]!;
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
      }
      ctx.stroke();
    } else {
      ctx.stroke();
    }
  }
}

const scratchScreenA: ScreenPoint = { x: 0, y: 0 };
const scratchScreenB: ScreenPoint = { x: 0, y: 0 };
const scratchScreenC: ScreenPoint = { x: 0, y: 0 };

/** 原 drawTrack3D() */
export function drawTrack3D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: KLVisualScene,
  options: KLDrawOptions,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#101B2B";
  ctx.fillRect(0, 0, width, height);

  const previewYaw = options.previewYaw ?? scene.previewYaw;
  const yaw0 = previewYaw ?? Math.PI / 5;
  const pitch = previewYaw != null && scene.moduleCount > 1 ? (25 * Math.PI) / 180 : Math.PI / 6;
  const points = framingPoints(scene);
  if (!points.length) return;

  let yaw = yaw0;
  const padding = scene.moduleCount > 1 && previewYaw == null ? 1 : 16;
  if (scene.moduleCount > 2 && previewYaw == null) yaw = resolveAutoYaw(scene, points, width, height);

  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const sinYawSinPitch = sinYaw * sinPitch;
  const cosYawSinPitch = cosYaw * sinPitch;
  const bounds = projectBounds(scene, points, yaw, pitch);
  const fit = Math.min(
    (width - 2 * padding) / Math.max(bounds.maxX - bounds.minX, 1),
    (height - 64) / Math.max(bounds.maxY - bounds.minY, 1),
  );
  const baseScale = scene.moduleCount > 2 ? fit : Math.max(0.02, fit);
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(options.zoom) || MIN_ZOOM));
  const viewport = clampPreviewViewport(width, height, zoom, options.viewport ?? ZERO_VIEWPORT);
  const scale = baseScale * zoom;
  const centerX = width / 2 + viewport.x;
  const centerY = height * (scene.moduleCount > 1 && previewYaw == null ? 0.5 : 0.56) + viewport.y;
  const centerMidX = (bounds.minX + bounds.maxX) / 2;
  const centerMidY = (bounds.minY + bounds.maxY) / 2;
  const project = (point: KLPoint, out: ScreenPoint): ScreenPoint => {
    const rawX = cosYaw * point.x - sinYaw * point.y;
    const rawY = sinYawSinPitch * point.x + cosYawSinPitch * point.y - cosPitch * zOf(point);
    out.x = centerX + (rawX - centerMidX) * scale;
    out.y = centerY + (rawY - centerMidY) * scale;
    return out;
  };
  drawFace(ctx, scene.ground, "#263440", null, undefined, true, project);

  const drawables = sortedDrawables(scene, yaw, pitch);
  for (let drawIndex = 0; drawIndex < drawables.length; drawIndex++) {
    const face = drawables[drawIndex]!;
    drawFace(ctx, face.points, face.color || "#d7d9d7", face.color || "#7d888e", face.strokeEdges, face.type !== "road-paint", project);
  }

  const selectedModuleId = options.selectedModuleId;
  const extraSelected = options.selectedModuleIds;
  if (selectedModuleId || (extraSelected && extraSelected.length)) {
    const index = highlightFacesByModule(scene);
    const drawn = highlightDrawnScratch;
    drawn.clear();
    const highlight = (uid: string | undefined) => {
      if (!uid) return;
      const faces = index.get(uid) ?? EMPTY_FACES;
      for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
        const face = faces[faceIndex]!;
        if (drawn.has(face)) continue;
        drawn.add(face);
        drawFace(ctx, face.points, "rgba(56, 189, 248, 0.6)", null, undefined, false, project);
      }
    };
    highlight(selectedModuleId);
    const extraUids = extraSelected ?? [];
    for (let uidIndex = 0; uidIndex < extraUids.length; uidIndex++) highlight(extraUids[uidIndex]!);
  }

  const roadPrints = scene.roadPrints || [];
  if (roadPrints.length) {
    ctx.beginPath();
    for (let printIndex = 0; printIndex < roadPrints.length; printIndex++) {
      const print = roadPrints[printIndex]!;
      for (let index = 0; index < print.points.length; index++) {
        const at = project(print.points[index]!, scratchScreenA);
        if (index) ctx.lineTo(at.x, at.y);
        else ctx.moveTo(at.x, at.y);
      }
      ctx.closePath();
    }
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fill();
    ctx.save();
    ctx.clip();
    const modules = roadPrintModules(scene);
    const lines = scene.lines || [];
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex]!;
      if (line.moduleId && modules.has(line.moduleId)) drawFace(ctx, line.points, null, line.color || null, undefined, true, project);
    }
    ctx.restore();
  }

  const supports = scene.supports || [];
  for (let supportIndex = 0; supportIndex < supports.length; supportIndex++) {
    const support = supports[supportIndex]!;
    const from = project(support.from, scratchScreenA);
    const to = project(support.to, scratchScreenB);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = "#9eabb0";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const dropFaceList = dropFaces(scene);
  for (let dropIndex = 0; dropIndex < dropFaceList.length; dropIndex++) {
    const face = dropFaceList[dropIndex]!;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let pointIndex = 0; pointIndex < face.points.length; pointIndex++) {
      const point = face.points[pointIndex]!;
      const z = zOf(point);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const label = `${Math.round((maxZ - minZ) / 0.12 / 10)}cm`;
    const points = face.points as [KLPoint, KLPoint, KLPoint, KLPoint];
    let a = points[0];
    let b = points[1];
    let c = points[2];
    let d = points[3];
    const projectedA = project(a, scratchScreenA);
    const projectedB = project(b, scratchScreenB);
    if (projectedB.x < projectedA.x) {
      const swapA = a;
      a = b;
      b = swapA;
      const swapC = c;
      c = d;
      d = swapC;
    }
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const drop = a.z! - d.z!;
    if (span > 0 && drop > 0) {
      const from = projectedA;
      const to = projectedB;
      const bottom = project(d, scratchScreenC);
      const size = Math.min(0.58 * drop, 0.16 * span);
      ctx.save();
      ctx.transform((to.x - from.x) / span, (to.y - from.y) / span, (bottom.x - from.x) / drop, (bottom.y - from.y) / drop, from.x, from.y);
      ctx.font = `700 ${size}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#E8E5DF";
      ctx.fillText(label, span / 2, drop / 2 + 0.04 * size);
      ctx.restore();
    }
  }

  if (options.showDifficultyLabels) {
    drawDifficultyLabels(ctx, width, height, scene as unknown as {
      difficultyLabels: typeof scene.difficultyLabels;
      faces: Array<{ type: string; points: KLPoint[] }>;
    }, (point: KLPoint) => project(point, { x: 0, y: 0 }), { toggleTop: 45 });
  }
}
