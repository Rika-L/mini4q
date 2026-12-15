/**
 * 2D 赛道绘制器。
 *
 * 这里只负责把求解后的布局绘制到 canvas：先把世界坐标转换为屏幕坐标，再按
 * 路面、墙面、接缝、标注、覆盖层的顺序输出。绘制顺序与颜色参数由快照测试锁定。
 */
import crossoverVisual from "./crossover-visual";
import { isAngleSlopeCatalogId } from "./runtime";
import { roadPrintLabelsFor, roadPrintFaces } from "./road-print";
import { difficultyLabelModules } from "./scene";
import { difficultyLabelText, findVisuallyJoinedCliffPorts } from "./visual-layout";
import { surfaceColors } from "./surface-colors";
import { appendReversed } from "./polygon-path";
import type {
  KLCatalogDef,
  KLDragPreview,
  KLDraw2DOptions,
  KLLayout,
  KLPoint,
  KLTransform,
} from "./types";

type Point = KLPoint & { x: number; y: number };
type Box = { x: number; y: number; width: number; height: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
type ScreenPoint = { x: number; y: number };
type Mesh = {
  moduleId: string;
  laneIndex: number;
  left: Point[];
  right: Point[];
  points?: Point[];
  wallHeight?: number;
  [key: string]: unknown;
};
type Module = {
  id: string;
  catalogId: string;
  databaseShape?: KLCatalogDef["databaseShape"];
  pose: { x: number; y: number; angle: number };
  boundaries: Point[][];
  centerline: Point[];
  inlet: Point & { heading?: number };
  outlet: Point;
  [key: string]: unknown;
};
type Def = KLCatalogDef & { startLine?: string; laneCount?: number; [key: string]: unknown };
type TrackMeta = Record<string, Def> & { laneCount?: number; startLine?: string };

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 1;
const LINE_SIMPLIFY_TOLERANCE = 0.02;
const LINE_SIMPLIFY_TOLERANCE_SQ = LINE_SIMPLIFY_TOLERANCE * LINE_SIMPLIFY_TOLERANCE;
const DIFFICULTY_TOGGLE_TOP = 45;
const SAVE_BUTTON_TOP = 12;
const VIEWPORT_MIN_ZOOM = 1;
const VIEWPORT_MAX_ZOOM = 2;
const TAU = 2 * Math.PI;
const BANK_APPROACH_IDS = new Set(["bank", "jcjc-bank-approach"]);
const EMPTY_BOXES: Box[] = [];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function createCanvasTransform(
  width: number,
  height: number,
  zoom = 1,
  viewport: { x?: number; y?: number } = { x: 0, y: 0 },
  displayScale = 1,
): KLTransform {
  const safeScale = isFiniteNumber(displayScale) && displayScale > 0 ? displayScale : 1;
  const safeWidth = isFiniteNumber(width) && width > 0 ? width : 520;
  const safeHeight = isFiniteNumber(height) && height > 0 ? height : 460;
  const safeZoom = isFiniteNumber(zoom) ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)) : 1;
  const scale = Math.max(
    0.05,
    Math.min(safeWidth / 520, safeHeight / 460) * safeZoom * safeScale,
  );
  const originX = safeWidth / 2 + (isFiniteNumber(viewport?.x) ? viewport.x : 0);
  const originY = safeHeight / 2 + (isFiniteNumber(viewport?.y) ? viewport.y : 0);
  return {
    scale,
    toScreen: (point) => ({ x: originX + point.x * scale, y: originY + point.y * scale }),
    writeScreen: (point, out) => {
      out.x = originX + point.x * scale;
      out.y = originY + point.y * scale;
    },
    toWorld: (point) => ({ x: (point.x - originX) / scale, y: (point.y - originY) / scale }),
  };
}

// 路径简化每帧对每个网格都调用；复用屏幕点数组、标记 stamps 与栈，避免反复分配 Set/二元组。
const pathScreenPoints: ScreenPoint[] = [];
let pathKept = new Int32Array(0);
let pathKeptGeneration = 0;
const pathStack: number[] = [];

function traceSimplifiedPath(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  transform: KLTransform,
  first = 0,
  lastExclusive = points.length,
): void {
  const count = lastExclusive - first;
  while (pathScreenPoints.length < count) pathScreenPoints.push({ x: 0, y: 0 });
  if (pathKept.length < count) pathKept = new Int32Array(count);
  const generation = ++pathKeptGeneration;
  const writeScreen = transform.writeScreen;
  for (let i = 0; i < count; i++) {
    const screen = pathScreenPoints[i]!;
    if (writeScreen) writeScreen(points[first + i]!, screen);
    else {
      const at = transform.toScreen(points[first + i]!);
      screen.x = at.x;
      screen.y = at.y;
    }
  }
  traceSimplifiedScreenPath(ctx, count, generation, false);
}

/** 对 pathScreenPoints 的前 count 个点做 Douglas-Peucker 简化并描边。 */
function traceSimplifiedScreenPath(
  ctx: CanvasRenderingContext2D,
  count: number,
  generation: number,
  close: boolean,
): void {
  const screenPoints = pathScreenPoints;
  const lastIndex = count - 1;
  ctx.moveTo(screenPoints[0]!.x, screenPoints[0]!.y);
  pathKept[0] = generation;
  pathKept[lastIndex] = generation;
  pathStack.length = 0;
  pathStack.push(0, lastIndex);
  while (pathStack.length) {
    const end = pathStack.pop()!;
    const start = pathStack.pop()!;
    const startPoint = screenPoints[start]!;
    const endPoint = screenPoints[end]!;
    const dx = endPoint.x - startPoint.x;
    const dy = endPoint.y - startPoint.y;
    const lengthSq = dx * dx + dy * dy;
    let farthest = -1;
    let farthestDistanceSq = LINE_SIMPLIFY_TOLERANCE_SQ;
    for (let index = start + 1; index < end; index++) {
      const candidate = screenPoints[index]!;
      const offsetX = candidate.x - startPoint.x;
      const offsetY = candidate.y - startPoint.y;
      let ratio = 0;
      if (lengthSq) {
        const raw = (offsetX * dx + offsetY * dy) / lengthSq;
        ratio = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
      }
      const residualX = offsetX - ratio * dx;
      const residualY = offsetY - ratio * dy;
      const distanceSq = residualX * residualX + residualY * residualY;
      if (distanceSq >= farthestDistanceSq) {
        farthestDistanceSq = distanceSq;
        farthest = index;
      }
    }
    if (farthest >= 0) {
      pathKept[farthest] = generation;
      pathStack.push(start, farthest, farthest, end);
    }
  }
  for (let index = 1; index <= lastIndex; index++) {
    if (pathKept[index] === generation) ctx.lineTo(screenPoints[index]!.x, screenPoints[index]!.y);
  }
  if (close) ctx.closePath();
}

/** 直接描 left + right 逆序闭合轮廓，省去每帧拼接临时点数组。 */
function traceMeshOutline(
  ctx: CanvasRenderingContext2D,
  left: Point[],
  right: Point[],
  transform: KLTransform,
  close = false,
  first = 0,
  lastExclusive = left.length,
): void {
  const usableLastExclusive = Math.min(lastExclusive, left.length, right.length);
  if (first >= usableLastExclusive) return;
  lastExclusive = usableLastExclusive;
  ctx.beginPath();
  const leftCount = lastExclusive - first;
  const count = leftCount * 2;
  while (pathScreenPoints.length < count) pathScreenPoints.push({ x: 0, y: 0 });
  if (pathKept.length < count) pathKept = new Int32Array(count);
  const generation = ++pathKeptGeneration;
  const writeScreen = transform.writeScreen;
  for (let index = 0; index < leftCount; index++) {
    const target = pathScreenPoints[index]!;
    const point = left[first + index]!;
    if (writeScreen) writeScreen(point, target);
    else {
      const at = transform.toScreen(point);
      target.x = at.x;
      target.y = at.y;
    }
  }
  for (let index = 0; index < leftCount; index++) {
    const target = pathScreenPoints[leftCount + index]!;
    const point = right[lastExclusive - 1 - index]!;
    if (writeScreen) writeScreen(point, target);
    else {
      const at = transform.toScreen(point);
      target.x = at.x;
      target.y = at.y;
    }
  }
  const screenPoints = pathScreenPoints;
  const lastIndex = count - 1;
  ctx.moveTo(screenPoints[0]!.x, screenPoints[0]!.y);
  pathKept[0] = generation;
  pathKept[lastIndex] = generation;
  pathStack.length = 0;
  pathStack.push(0, lastIndex);
  while (pathStack.length) {
    const end = pathStack.pop()!;
    const start = pathStack.pop()!;
    const startPoint = screenPoints[start]!;
    const endPoint = screenPoints[end]!;
    const dx = endPoint.x - startPoint.x;
    const dy = endPoint.y - startPoint.y;
    const lengthSq = dx * dx + dy * dy;
    let farthest = -1;
    let farthestDistanceSq = LINE_SIMPLIFY_TOLERANCE_SQ;
    for (let index = start + 1; index < end; index++) {
      const candidate = screenPoints[index]!;
      const offsetX = candidate.x - startPoint.x;
      const offsetY = candidate.y - startPoint.y;
      let ratio = 0;
      if (lengthSq) {
        const raw = (offsetX * dx + offsetY * dy) / lengthSq;
        ratio = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
      }
      const residualX = offsetX - ratio * dx;
      const residualY = offsetY - ratio * dy;
      const distanceSq = residualX * residualX + residualY * residualY;
      if (distanceSq >= farthestDistanceSq) {
        farthestDistanceSq = distanceSq;
        farthest = index;
      }
    }
    if (farthest >= 0) {
      pathKept[farthest] = generation;
      pathStack.push(start, farthest, farthest, end);
    }
  }
  for (let index = 1; index <= lastIndex; index++) {
    if (pathKept[index] === generation) ctx.lineTo(screenPoints[index]!.x, screenPoints[index]!.y);
  }
  if (close) ctx.closePath();
}

function tracePath(ctx: CanvasRenderingContext2D, points: Point[] | undefined, transform: KLTransform, close = false): void {
  if (points && points.length) {
    ctx.beginPath();
    traceSimplifiedPath(ctx, points, transform);
    if (close) ctx.closePath();
  }
}

/** 旋转后的 crossover 轮廓：直接写入屏幕点，省去每帧 map 出的临时点数组。 */
function traceTransformedPath(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>,
  originX: number,
  originY: number,
  cosine: number,
  sine: number,
  transform: KLTransform,
  close = false,
): void {
  if (!points.length) return;
  ctx.beginPath();
  const count = points.length;
  while (pathScreenPoints.length < count) pathScreenPoints.push({ x: 0, y: 0 });
  if (pathKept.length < count) pathKept = new Int32Array(count);
  const generation = ++pathKeptGeneration;
  const scale = transform.scale;
  for (let index = 0; index < count; index++) {
    const point = points[index]!;
    const screen = pathScreenPoints[index]!;
    screen.x = originX + (point.x * cosine - point.y * sine) * scale;
    screen.y = originY + (point.x * sine + point.y * cosine) * scale;
  }
  traceSimplifiedScreenPath(ctx, count, generation, close);
}

/** 直接描两点线段，省去端盖每次分配的临时点数组。 */
function traceSegment(ctx: CanvasRenderingContext2D, a: Point, b: Point, transform: KLTransform): void {
  ctx.beginPath();
  appendSegment(ctx, a, b, transform);
}

/** 在当前路径上追加一条两点线段，不重新 beginPath。 */
function appendSegment(ctx: CanvasRenderingContext2D, a: Point, b: Point, transform: KLTransform): void {
  const scratch = pathScreenPoints;
  while (scratch.length < 2) scratch.push({ x: 0, y: 0 });
  const writeScreen = transform.writeScreen;
  if (writeScreen) {
    writeScreen(a, scratch[0]!);
    writeScreen(b, scratch[1]!);
  } else {
    const atA = transform.toScreen(a);
    const atB = transform.toScreen(b);
    scratch[0]!.x = atA.x;
    scratch[0]!.y = atA.y;
    scratch[1]!.x = atB.x;
    scratch[1]!.y = atB.y;
  }
  ctx.moveTo(scratch[0]!.x, scratch[0]!.y);
  ctx.lineTo(scratch[1]!.x, scratch[1]!.y);
}

function meshTopZ(mesh: Mesh): number {
  let maxZ = 0;
  const left = mesh.left || [];
  const right = mesh.right || [];
  for (let index = 0; index < left.length; index++) maxZ = Math.max(maxZ, left[index]!.z || 0);
  for (let index = 0; index < right.length; index++) maxZ = Math.max(maxZ, right[index]!.z || 0);
  return maxZ;
}

const meshesByModuleCache = new WeakMap<KLLayout, Map<string, Mesh[]>>();
const EMPTY_MESHES: Mesh[] = [];
/** fourUp 模块按堆叠高度排序的结果只依赖 layout 与模块定义；每帧绘制复用，避免 slice+sort。 */
const stackSortedMeshesCache = new WeakMap<KLLayout, Map<string, Mesh[]>>();
function sortMeshesByStack(layout: KLLayout, meshes: Mesh[], def: Module): Mesh[] {
  if (!def.databaseShape?.fourUp) return meshes;
  let cache = stackSortedMeshesCache.get(layout);
  if (!cache) {
    cache = new Map();
    stackSortedMeshesCache.set(layout, cache);
  }
  const cached = cache.get(def.id);
  if (cached) return cached;
  const decorated = new Array<{ mesh: Mesh; topZ: number }>(meshes.length);
  for (let index = 0; index < meshes.length; index++) {
    decorated[index] = { mesh: meshes[index]!, topZ: meshTopZ(meshes[index]!) };
  }
  decorated.sort((a, b) => a.topZ - b.topZ || a.mesh.laneIndex - b.mesh.laneIndex);
  const sorted = new Array<Mesh>(decorated.length);
  for (let index = 0; index < decorated.length; index++) sorted[index] = decorated[index]!.mesh;
  cache.set(def.id, sorted);
  return sorted;
}
type DifficultyScene = {
  difficultyLabels: Array<{ moduleId: string; text?: string; point: Point }>;
  faces: Array<{ type: string; points: Point[] }>;
};
const difficultySceneCache = new WeakMap<KLLayout, WeakMap<TrackMeta, DifficultyScene>>();
const toggleReservedScratch: Box[] = [];

/** 难点标注的静态输入只依赖 layout 与目录；缓存标签源和路面轮廓，避免每帧重建。 */
function difficultyLabelsScene(
  layout: KLLayout,
  trackMeta: TrackMeta,
): DifficultyScene {
  let byMeta = difficultySceneCache.get(layout);
  if (!byMeta) {
    byMeta = new WeakMap();
    difficultySceneCache.set(layout, byMeta);
  }
  const cached = byMeta.get(trackMeta);
  if (cached) return cached;
  const labelModules = difficultyLabelModules(layout, trackMeta);
  const difficultyLabels: Array<{ moduleId: string; text?: string; point: Point }> = [];
  for (let labelIndex = 0; labelIndex < labelModules.length; labelIndex++) {
    const module = labelModules[labelIndex]!;
    const def = trackMeta[module.catalogId];
    const point = module.centerline && module.centerline[Math.floor(module.centerline.length / 2)];
    if (def.label && point) {
      difficultyLabels.push({ moduleId: module.id, text: difficultyLabelText(layout, module, trackMeta), point });
    }
  }
  const faces = new Array<{ type: string; points: Point[] }>((layout.meshes || []).length);
  for (let index = 0; index < (layout.meshes || []).length; index++) {
    const mesh = layout.meshes[index]!;
    faces[index] = { type: "road", points: appendReversed(mesh.left, mesh.right) };
  }
  const scene = { difficultyLabels, faces };
  byMeta.set(trackMeta, scene);
  return scene;
}

function meshesForModule(layout: KLLayout, module: Module): Mesh[] {
  let index = meshesByModuleCache.get(layout);
  if (!index) {
    index = new Map<string, Mesh[]>();
    const sourceMeshes = layout.meshes || [];
    for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
      const mesh = sourceMeshes[meshIndex]!;
      const bucket = index.get(mesh.moduleId);
      if (bucket) bucket.push(mesh);
      else index.set(mesh.moduleId, [mesh]);
    }
    meshesByModuleCache.set(layout, index);
  }
  return sortMeshesByStack(layout, index.get(module.id) ?? EMPTY_MESHES, module);
}
const rainbowChangerMeshesCache = new WeakMap<Module, Mesh[] | null>();

function rainbowChangerMeshes(module: Module): Mesh[] | null {
  const cached = rainbowChangerMeshesCache.get(module);
  if (cached !== undefined) return cached;
  const meshes = buildRainbowChangerMeshes(module);
  rainbowChangerMeshesCache.set(module, meshes);
  return meshes;
}

function buildRainbowChangerMeshes(module: Module): Mesh[] | null {
  if (module.databaseShape?.key !== "rainbow-changer") return null;
  if (module.databaseShape.lanes.length !== 3) return null;
  const angle = (module.pose.angle * Math.PI) / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const toWorld = (x: number, y: number): Point => {
    const localX = 0.12 * (1257 - x);
    const localY = 0.12 * (y - 172.5);
    return {
      x: module.pose.x + localX * cosine - localY * sine,
      y: module.pose.y + localX * sine + localY * cosine,
      z: 0,
    };
  };
  const buildEdge = (endX: number, y: number, radius: number): Point[] => {
    const points: Point[] = new Array(121);
    let cursor = 0;
    for (let index = 0; index <= 12; index++) {
      points[cursor++] = toWorld(1257 - (1257 - endX) * index / 12, y - radius);
    }
    for (let index = 1; index <= 96; index++) {
      const theta = (Math.PI * index) / 96;
      points[cursor++] = toWorld(endX - radius * Math.sin(theta), y - radius * Math.cos(theta));
    }
    for (let index = 1; index <= 12; index++) {
      points[cursor++] = toWorld(endX + (1257 - endX) * index / 12, y + radius);
    }
    return points;
  };
  const makeMesh = (laneIndex: number, endX: number, y: number, leftRadius: number, rightRadius: number): Mesh => ({
    moduleId: module.id,
    laneIndex,
    left: buildEdge(endX, y, leftRadius),
    right: buildEdge(endX, y, rightRadius),
  });
  return [
    makeMesh(0, 717, 774.5, 659.5, 544.5),
    makeMesh(1, 717, 774.5, 544.5, 429.5),
    makeMesh(2, 602, 602, 602, 487),
  ];
}

function meshesForDrawing(layout: KLLayout, module: Module): Mesh[] {
  return rainbowChangerMeshes(module) || meshesForModule(layout, module);
}

/** 按车道序号排序的绘制网格只依赖模块几何；悬崖描边与路面字每帧都要，缓存避免重复 slice+sort。 */
const laneSortedMeshesCache = new WeakMap<Module, Mesh[]>();
function laneSortedMeshes(layout: KLLayout, module: Module): Mesh[] {
  const cached = laneSortedMeshesCache.get(module);
  if (cached) return cached;
  const sorted = meshesForDrawing(layout, module).slice().sort((a, b) => a.laneIndex - b.laneIndex);
  laneSortedMeshesCache.set(module, sorted);
  return sorted;
}

const roadPrintCache = new WeakMap<KLLayout, Map<string, Array<{ laneIndex: number; points: Point[]; text: string }>>>();
const roadPrintPointScratch: ScreenPoint = { x: 0, y: 0 };

/** layout 在一次编辑内不可变；绘制每帧都会调用，缓存排序结果避免重复扫描所有顶点。 */
const orderedMeshesCache = new WeakMap<KLLayout, Mesh[]>();
interface CachedPorts {
  connected: Set<string>;
  cliffs: Set<string>;
  incoming: Set<string>;
  outgoing: Set<string>;
  /** `${moduleId}:inlet/outlet`，绘制时逐面查询，预先拼好避免每帧生成大量临时字符串。 */
  inletKeys: Map<string, string>;
  outletKeys: Map<string, string>;
}

const layoutPortsCache = new WeakMap<KLLayout, CachedPorts>();
const moduleByIdCache = new WeakMap<KLLayout, Map<string, Module>>();

function orderedVisibleMeshes(layout: KLLayout, moduleById: Map<string, Module>): Mesh[] {
  const cached = orderedMeshesCache.get(layout);
  if (cached) return cached;
  const byModule = new Map<string, Mesh[]>();
  const sourceMeshes = layout.meshes || [];
  const sourceModules = layout.modules || [];
  for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
    const mesh = sourceMeshes[meshIndex]!;
    const list = byModule.get(mesh.moduleId);
    if (list) list.push(mesh);
    else byModule.set(mesh.moduleId, [mesh]);
  }
  const topOf = (module: Module): number => {
    let maxZ = -Infinity;
    const meshes = byModule.get(module.id);
    if (!meshes) return 0;
    for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
      const mesh = meshes[meshIndex]!;
      const left = mesh.left || [];
      const right = mesh.right || [];
      for (let pointIndex = 0; pointIndex < left.length; pointIndex++) {
        const point = left[pointIndex]!;
        const z = point.z;
        if (isFiniteNumber(z) && z > maxZ) maxZ = z;
      }
      for (let pointIndex = 0; pointIndex < right.length; pointIndex++) {
        const point = right[pointIndex]!;
        const z = point.z;
        if (isFiniteNumber(z) && z > maxZ) maxZ = z;
      }
    }
    return Number.isFinite(maxZ) ? maxZ : 0;
  };
  const ordered = new Array<{ module: Module; index: number; top: number }>(sourceModules.length);
  for (let index = 0; index < sourceModules.length; index++) {
    const module = sourceModules[index] as Module;
    ordered[index] = { module, index, top: topOf(module) };
  }
  ordered.sort((a, b) => a.top - b.top || b.index - a.index);
  const result: Mesh[] = [];
  for (let index = 0; index < ordered.length; index++) {
    const module = ordered[index]!.module;
    if (!moduleById.has(module.id)) continue;
    const special = rainbowChangerMeshes(module);
    if (special) {
      for (let meshIndex = 0; meshIndex < special.length; meshIndex++) result.push(special[meshIndex]!);
    } else {
      const meshes = sortMeshesByStack(layout, byModule.get(module.id) ?? [], module);
      for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) result.push(meshes[meshIndex]!);
    }
  }
  orderedMeshesCache.set(layout, result);
  return result;
}

function isRainbowModule(module: Module): boolean {
  return module.databaseShape?.kind === "rainbow";
}

const rainbowOutlinesCache = new WeakMap<Module, Point[][]>();

function rainbowOutlines(layout: KLLayout, module: Module): Point[][] {
  const cached = rainbowOutlinesCache.get(module);
  if (cached) return cached;
  const meshes = meshesForDrawing(layout, module);
  if (module.databaseShape?.key === "rainbow-changer" && module.databaseShape.lanes.length === 3) {
    const outlines = new Array<Point[]>(meshes.length);
    for (let index = 0; index < meshes.length; index++) {
      const mesh = meshes[index]!;
      outlines[index] = appendReversed(mesh.left, mesh.right);
    }
    rainbowOutlinesCache.set(module, outlines);
    return outlines;
  }
  const flat: Mesh[] = [];
  const raised: Mesh[] = [];
  for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
    const mesh = meshes[meshIndex]!;
    const topZ = meshTopZ(mesh);
    if (topZ === 0) flat.push(mesh);
    else if (topZ > 0) raised.push(mesh);
  }
  const outlines = new Array<Point[]>(flat.length);
  for (let index = 0; index < flat.length; index++) {
    const mesh = flat[index]!;
    outlines[index] = appendReversed(mesh.left, mesh.right);
  }
  if (raised.length) outlines.push(appendReversed(raised[0]!.left, raised[raised.length - 1]!.right));
  rainbowOutlinesCache.set(module, outlines);
  return outlines;
}

interface OutlineStyle {
  lineDash?: number[] | null;
  fillStyle?: string;
  stroke?: boolean;
  strokeStyle?: string;
  lineWidth?: number;
}

/** 虚线高亮的固定数组，跨帧复用避免每次创建。 */
const REPLACEMENT_DASH = [6, 4];
/** 关闭虚线的固定空数组，跨帧复用避免每次描边创建。 */
const NO_DASH: number[] = [];
/** 虚拟起点彩虹线的固定配色，跨模块复用避免每帧分配。 */
const START_LINE_COLORS = ["#e75d63", "#eca04f", "#ebd45d", "#5dbb86", "#529fd6", "#8c73c1"];

function drawModuleOutline(
  ctx: CanvasRenderingContext2D,
  layout: KLLayout,
  module: Module,
  transform: KLTransform,
  style: OutlineStyle = {},
): void {
  if (style.lineDash) ctx.setLineDash(style.lineDash);
  const fillStyle = style.fillStyle;
  const strokeStyle = style.strokeStyle || "#185aac";
  const lineWidth = style.lineWidth || 2.5;
  const stroke = style.stroke !== false;
  if (isRainbowModule(module)) {
    const outlines = rainbowOutlines(layout, module);
    for (let outlineIndex = 0; outlineIndex < outlines.length; outlineIndex++) {
      const outline = outlines[outlineIndex]!;
      ctx.beginPath();
      traceSimplifiedPath(ctx, outline, transform);
      ctx.closePath();
      if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth; ctx.stroke(); }
    }
  } else {
    traceMeshOutline(ctx, module.boundaries[0]!, module.boundaries[module.boundaries.length - 1]!, transform, true);
    if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }
  if (style.lineDash) ctx.setLineDash(NO_DASH);
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const adjusted = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + adjusted, y);
  ctx.lineTo(x + width - adjusted, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + adjusted);
  ctx.lineTo(x + width, y + height - adjusted);
  ctx.quadraticCurveTo(x + width, y + height, x + width - adjusted, y + height);
  ctx.lineTo(x + adjusted, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - adjusted);
  ctx.lineTo(x, y + adjusted);
  ctx.quadraticCurveTo(x, y, x + adjusted, y);
  ctx.closePath();
}

function disclaimerBox(width: number, height: number, bottom = 17): Box & { unit: number } {
  const unit = width / 375;
  return {
    x: width - 137.2 * unit,
    y: height - (bottom + 36) * unit,
    width: 123.2 * unit,
    height: 36 * unit,
    unit,
  };
}
interface ZoomStyle {
  bottom?: number;
  minZoom?: number;
  maxZoom?: number;
}

function drawZoomControls(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  zoom: number,
  style: ZoomStyle = {},
): void {
  const box = disclaimerBox(width, height, style.bottom);
  const { x, y, width: boxWidth, height: boxHeight, unit } = box;
  const min = style.minZoom == null ? MIN_ZOOM : style.minZoom;
  const max = style.maxZoom == null ? MAX_ZOOM : style.maxZoom;
  const scale = 0.8 * unit;
  roundedRectPath(ctx, x, y, boxWidth, boxHeight, 11 * scale);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#d9e3ef";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 46 * scale, y + 10 * scale);
  ctx.lineTo(x + 46 * scale, y + 35 * scale);
  ctx.moveTo(x + 108 * scale, y + 10 * scale);
  ctx.lineTo(x + 108 * scale, y + 35 * scale);
  ctx.strokeStyle = "#e9edf3";
  ctx.stroke();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = `600 ${22 * scale}px sans-serif`;
  ctx.fillStyle = zoom <= min ? "#c5cfda" : "#185aac";
  ctx.fillText("−", x + 23 * scale, y + 22 * scale);
  ctx.fillStyle = "#243b5e";
  ctx.font = `700 ${12 * scale}px sans-serif`;
  ctx.fillText(`${Math.round(100 * zoom)}%`, x + 77 * scale, y + 23 * scale);
  ctx.fillStyle = zoom >= max ? "#c5cfda" : "#185aac";
  ctx.font = `600 ${22 * scale}px sans-serif`;
  ctx.fillText("＋", x + 131 * scale, y + 22 * scale);
}

function toggleBox(width: number, top = 12): Box & { unit: number } {
  const unit = width / 375;
  return { x: 12 * unit, y: top * unit, width: 76 * unit, height: 28 * unit, unit };
}

function difficultyToggleBox(width: number): Box & { unit: number } {
  return toggleBox(width, DIFFICULTY_TOGGLE_TOP);
}

function drawDifficultyToggle(
  ctx: CanvasRenderingContext2D,
  width: number,
  active: boolean,
  options: { variant?: string; top?: number } = {},
): void {
  const light = options.variant === "2d";
  const box = toggleBox(width, options.top);
  const { x, y, width: boxWidth, height: boxHeight, unit } = box;
  roundedRectPath(ctx, x, y, boxWidth, boxHeight, boxHeight / 2);
  ctx.fillStyle = light ? (active ? "#e9f5ffed" : "#ffffffed") : active ? "#123a55eb" : "#101b2bcc";
  ctx.fill();
  ctx.strokeStyle = light ? (active ? "#185aacc7" : "#8190a075") : active ? "#65d8ffc7" : "#8190a075";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = light ? (active ? "#185aac" : "#53647bd1") : active ? "#8fe3fff0" : "#c6d0dad1";
  ctx.font = `700 ${10 * unit}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("难点说明", x + boxWidth / 2, y + boxHeight / 2 + 0.5 * unit);
}

function cross2(from: ScreenPoint, to: ScreenPoint, point: ScreenPoint): number {
  return (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x);
}

function segmentsCross(a: ScreenPoint, b: ScreenPoint, c: ScreenPoint, d: ScreenPoint): boolean {
  const abC = cross2(a, b, c);
  const abD = cross2(a, b, d);
  const cdA = cross2(c, d, a);
  const cdB = cross2(c, d, b);
  return ((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0));
}

const boxCornerX = [0, 0, 0, 0];
const boxCornerY = [0, 0, 0, 0];
const boxEdgeFrom: ScreenPoint = { x: 0, y: 0 };
const boxEdgeTo: ScreenPoint = { x: 0, y: 0 };

export function boxIntersectsPolygon(box: Box, polygon: ScreenPoint[] | undefined): boolean {
  if (!polygon || polygon.length < 3) return false;
  // 多边形可能来自损坏的标注布局数据；过滤掉空项与非有限坐标，避免读 .x/.y 抛错或污染相交判断。
  const valid = polygon.filter(
    (point) => !!point && typeof point === "object" && Number.isFinite(point.x) && Number.isFinite(point.y),
  );
  if (valid.length < 3) return false;
  polygon = valid;
  const minX = box.x;
  const maxX = box.x + box.width;
  const minY = box.y;
  const maxY = box.y + box.height;
  boxCornerX[0] = minX;
  boxCornerX[1] = maxX;
  boxCornerX[2] = maxX;
  boxCornerX[3] = minX;
  boxCornerY[0] = minY;
  boxCornerY[1] = minY;
  boxCornerY[2] = maxY;
  boxCornerY[3] = maxY;
  for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
    const cornerX = boxCornerX[cornerIndex]!;
    const cornerY = boxCornerY[cornerIndex]!;
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
      const current = polygon[index]!;
      const before = polygon[previous]!;
      if (
        current.y > cornerY !== before.y > cornerY &&
        cornerX < ((before.x - current.x) * (cornerY - current.y)) / (before.y - current.y || 1e-9) + current.x
      ) {
        inside = !inside;
      }
    }
    if (inside) return true;
  }
  for (let pointIndex = 0; pointIndex < polygon.length; pointIndex++) {
    const point = polygon[pointIndex]!;
    if (point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY) return true;
  }
  const from = boxEdgeFrom;
  const to = boxEdgeTo;
  for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
    const next = (cornerIndex + 1) % 4;
    from.x = boxCornerX[cornerIndex]!;
    from.y = boxCornerY[cornerIndex]!;
    to.x = boxCornerX[next]!;
    to.y = boxCornerY[next]!;
    for (let edgeIndex = 0; edgeIndex < polygon.length; edgeIndex++) {
      if (segmentsCross(from, to, polygon[edgeIndex]!, polygon[(edgeIndex + 1) % polygon.length]!)) return true;
    }
  }
  return false;
}

function boxOverlapsBounds(box: Box, bounds: Bounds): boolean {
  return box.x < bounds.maxX && box.x + box.width > bounds.minX && box.y < bounds.maxY && box.y + box.height > bounds.minY;
}

function measureLabelWidth(
  measure: ((text: string) => { width?: number }) | null | undefined,
  text: string,
  fontSize: number,
): number {
  const measured = typeof measure === "function" ? measure(text) : null;
  return measured && isFiniteNumber(measured.width) ? measured.width : String(text).length * fontSize * 0.92;
}
interface DifficultyLabelInput {
  labels?: Array<{ text?: string; point?: Point }>;
  roadPolygons?: Point[][];
  width: number;
  height: number;
  unit?: number;
  fontSize?: number;
  reserved?: Box[];
  measureText?: (text: string) => { width?: number };
}

interface PlacedLabel {
  text?: string;
  index: number;
  anchor: ScreenPoint;
  box: Box;
  line: { x1: number; y1: number; x2: number; y2: number };
  cost: number;
}

interface FallbackLabel {
  text?: string;
  index: number;
  number: number;
  point?: Point;
}

/** 难度标注的候选方向与距离：角度只依赖常量，预先算好避免逐标签重复 atan2。 */
const DIFFICULTY_LABEL_DIRECTIONS = [
  { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 },
  { x: -0.7071, y: -0.7071 }, { x: 0.7071, y: -0.7071 },
  { x: -0.7071, y: 0.7071 }, { x: 0.7071, y: 0.7071 },
].map((direction) => ({ ...direction, angle: Math.atan2(direction.y, direction.x) }));
const DIFFICULTY_LABEL_DISTANCES = [20, 30, 42, 56, 72, 90, 112, 136];
/** 难度标签的保留框列表每帧重建，复用同一数组避免分配。 */
const reservedScratch: Box[] = [];
const placedBoxScratch: Box[] = [];
const difficultyRoadPolygonsScratch: ScreenPoint[][] = [];
const difficultyRoadPolygonRows: ScreenPoint[][] = [];
const difficultyLabelInputsScratch: Array<{ text?: string; point: Point }> = [];
/** 难度标签候选框复用：visit 回调同步消费并复制字段，不持有引用。 */
const candidateBoxScratch: Box = { x: 0, y: 0, width: 0, height: 0 };
const candidateExpandedScratch: Box = { x: 0, y: 0, width: 0, height: 0 };

export function layoutDifficultyLabels(input: DifficultyLabelInput): { labels: PlacedLabel[]; fallback: FallbackLabel[] } {
  const labels = input.labels || [];
  const width = input.width;
  const height = input.height;
  const unit = input.unit || 1;
  const fontSize = input.fontSize || 10 * unit;
  const reserved = input.reserved || [];
  const measureText = input.measureText;
  const placed: PlacedLabel[] = [];
  const fallback: FallbackLabel[] = [];
  const edgeMargin = 5 * unit;
  const clearance = 2 * unit;
  const reservedMargin = 3 * unit;
  let centerX = 0;
  let centerY = 0;
  let roadPointCount = 0;
  const rawPolygons = input.roadPolygons || [];
  const roadPolygons: Array<typeof rawPolygons[number]> = [];
  const polygonBounds: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];
  for (let polygonIndex = 0; polygonIndex < rawPolygons.length; polygonIndex++) {
    const polygon = rawPolygons[polygonIndex]!;
    if (!polygon || polygon.length < 3) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let polygonPointCount = 0;
    for (let pointIndex = 0; pointIndex < polygon.length; pointIndex++) {
      const point = polygon[pointIndex]!;
      // 路面轮廓可能来自损坏的场景数据；非有限坐标会污染标注中心、包围盒与
      // 候选代价，使所有难点标签得到 NaN 排序值并丢到画布角落。
      if (!point || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) continue;
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
      centerX += point.x;
      centerY += point.y;
      roadPointCount++;
      polygonPointCount++;
    }
    if (polygonPointCount < 3) continue;
    roadPolygons.push(polygon);
    polygonBounds.push({ minX, minY, maxX, maxY });
  }
  const center = roadPointCount
    ? {
        x: centerX / roadPointCount,
        y: centerY / roadPointCount,
      }
    : { x: width / 2, y: height / 2 };
  // 标注锚点可能来自损坏的场景数据；非对象或非有限坐标无法定位，
  // 直接跳过这类标注，避免候选布局读取 anchor.x/.y 抛错并污染整帧。
  const validLabels: typeof labels = [];
  for (let index = 0; index < labels.length; index++) {
    const label = labels[index]!;
    const anchor = label?.point;
    if (!anchor || !isFiniteNumber(anchor.x) || !isFiniteNumber(anchor.y)) continue;
    validLabels.push(label);
  }
  const entries = new Array<{ label: (typeof labels)[number]; index: number; width: number; height: number }>(validLabels.length);
  for (let index = 0; index < validLabels.length; index++) {
    const label = validLabels[index]!;
    entries[index] = {
      label,
      index,
      width: measureLabelWidth(measureText, label.text ?? "", fontSize) + 8 * unit,
      height: fontSize + 8 * unit,
    };
  }
  const inBounds = (box: Box) =>
    box.x >= edgeMargin && box.y >= edgeMargin && box.x + box.width <= width - edgeMargin && box.y + box.height <= height - edgeMargin;
  // 把 margin 直接并入相交判定，避免在内层循环里为每个障碍框分配一个 expandBox 对象。
  const clearOfBoxes = (box: Box, boxes: Box[], margin = 0): boolean => {
    for (let index = 0; index < boxes.length; index++) {
      const other = boxes[index]!;
      if (
        box.x < other.x + other.width + margin && box.x + box.width > other.x - margin &&
        box.y < other.y + other.height + margin && box.y + box.height > other.y - margin
      ) return false;
    }
    return true;
  };
  type CandidateVisit = (
    box: Box,
    distance: number,
    closestX: number,
    closestY: number,
    leaderLength: number,
    angleDelta: number,
  ) => void;
  const visitCandidates = (entry: (typeof entries)[number], occupied: Box[], visit: CandidateVisit): void => {
    const anchor = entry.label.point!;
    const anchorAngle = Math.atan2(anchor.y - center.y, anchor.x - center.x);
    const halfWidth = entry.width / 2;
    const halfHeight = entry.height / 2;
    const expanded = candidateExpandedScratch;
    const scratchBox = candidateBoxScratch;
    for (let directionIndex = 0; directionIndex < DIFFICULTY_LABEL_DIRECTIONS.length; directionIndex++) {
      const direction = DIFFICULTY_LABEL_DIRECTIONS[directionIndex]!;
      const directionAngle = direction.angle;
      const directionDelta = directionAngle - anchorAngle;
      const angleDelta = Math.abs(Math.atan2(Math.sin(directionDelta), Math.cos(directionDelta)));
      for (let distanceIndex = 0; distanceIndex < DIFFICULTY_LABEL_DISTANCES.length; distanceIndex++) {
        const distance = DIFFICULTY_LABEL_DISTANCES[distanceIndex]! * unit;
        const x = anchor.x + direction.x * distance;
        const y = anchor.y + direction.y * distance;
        const box = scratchBox;
        box.x = x - halfWidth;
        box.y = y - halfHeight;
        box.width = entry.width;
        box.height = entry.height;
        if (!inBounds(box)) continue;
        if (!clearOfBoxes(box, reserved, reservedMargin) || !clearOfBoxes(box, occupied, reservedMargin)) continue;
        expanded.x = box.x - clearance;
        expanded.y = box.y - clearance;
        expanded.width = box.width + 2 * clearance;
        expanded.height = box.height + 2 * clearance;
        let overlapsRoad = false;
        for (let polygonIndex = 0; polygonIndex < roadPolygons.length; polygonIndex++) {
          if (
            boxOverlapsBounds(expanded, polygonBounds[polygonIndex]!) &&
            boxIntersectsPolygon(expanded, roadPolygons[polygonIndex]!)
          ) {
            overlapsRoad = true;
            break;
          }
        }
        if (overlapsRoad) continue;
        const closestX = Math.max(box.x, Math.min(anchor.x, box.x + box.width));
        const closestY = Math.max(box.y, Math.min(anchor.y, box.y + box.height));
        const leaderLength = Math.hypot(closestX - anchor.x, closestY - anchor.y);
        visit(box, distance, closestX, closestY, leaderLength, angleDelta);
      }
    }
  };
  const candidatesFor = (entry: (typeof entries)[number], occupied: Box[]): PlacedLabel[] => {
    const anchor = entry.label.point!;
    // 只需代价最低的一个候选，单趟取最小值即可，省去构建并排序完整候选表。
    let best: PlacedLabel | null = null;
    let bestCost = Infinity;
    visitCandidates(entry, occupied, (box, distance, closestX, closestY, leaderLength, angleDelta) => {
      const cost = distance + 0.35 * leaderLength + 8 * angleDelta * unit;
      if (cost >= bestCost) return;
      bestCost = cost;
      best = {
        text: entry.label.text,
        index: entry.index,
        anchor: { x: anchor.x, y: anchor.y },
        box: { x: box.x, y: box.y, width: box.width, height: box.height },
        line: { x1: anchor.x, y1: anchor.y, x2: closestX, y2: closestY },
        cost,
      };
    });
    return best === null ? [] : [best];
  };
  const countCandidates = (entry: (typeof entries)[number]): number => {
    let count = 0;
    visitCandidates(entry, EMPTY_BOXES, () => { count += 1; });
    return count;
  };
  const ordering = new Array<{ entry: (typeof entries)[number]; count: number }>(entries.length);
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]!;
    ordering[index] = { entry, count: countCandidates(entry) };
  }
  ordering.sort((a, b) => a.count - b.count || b.entry.width - a.entry.width || a.entry.index - b.entry.index);
  placedBoxScratch.length = 0;
  for (let orderIndex = 0; orderIndex < ordering.length; orderIndex++) {
    const entry = ordering[orderIndex]!.entry;
    const placement = candidatesFor(entry, placedBoxScratch)[0];
    if (placement) {
      placed.push(placement);
      placedBoxScratch.push(placement.box);
    } else {
      fallback.push({ text: entry.label.text, index: entry.index, number: fallback.length + 1, point: entry.label.point });
    }
  }
  return { labels: placed.sort((a, b) => a.index - b.index), fallback };
}
/** 难度标注只取 road 面；场景不可变，按 scene 缓存筛选结果，避免每帧扫描上万面。 */
const difficultyRoadFacesCache = new WeakMap<object, Array<{ type: string; points: Point[] }>>();
function difficultyRoadFaces(scene: { faces?: Array<{ type: string; points: Point[] }> }): Array<{ type: string; points: Point[] }> {
  const cached = difficultyRoadFacesCache.get(scene);
  if (cached) return cached;
  const road: Array<{ type: string; points: Point[] }> = [];
  const faces = scene.faces || [];
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    if (face.type === "road") road.push(face);
  }
  difficultyRoadFacesCache.set(scene, road);
  return road;
}

function renderDifficultyLabels(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: { difficultyLabels?: Array<{ text?: string; point?: Point }>; faces?: Array<{ type: string; points: Point[] }> },
  project: (point: Point, out: ScreenPoint) => ScreenPoint,
  options: {
    variant?: string;
    toggleTop?: number;
    startBox?: Box;
    reserved?: Box[];
    extraReserved?: Box[];
    disclaimer?: boolean;
  } = {},
): void {
  const labels = scene.difficultyLabels || [];
  if (!labels.length) return;
  const unit = width / 375;
  const fontSize = 10 * unit;
  const light = options.variant === "2d";
  reservedScratch.length = 0;
  if (options.reserved) {
    for (let boxIndex = 0; boxIndex < options.reserved.length; boxIndex++) reservedScratch.push(options.reserved[boxIndex]!);
  } else {
    reservedScratch.push(toggleBox(width, options.toggleTop), disclaimerBox(width, height, 52));
    const extraReserved = options.extraReserved || [];
    for (let boxIndex = 0; boxIndex < extraReserved.length; boxIndex++) reservedScratch.push(extraReserved[boxIndex]!);
  }
  const reserved = reservedScratch;
  if (options.disclaimer) {
    reserved.push({ x: 10 * unit, y: height - 49 * unit, width: width - 20 * unit, height: 39 * unit });
  }
  if (options.startBox) reserved.push(options.startBox);
  const roadFaces = difficultyRoadFaces(scene);
  const roadPolygons = difficultyRoadPolygonsScratch;
  roadPolygons.length = roadFaces.length;
  for (let faceIndex = 0; faceIndex < roadFaces.length; faceIndex++) {
    const points = roadFaces[faceIndex]!.points;
    let polygon = difficultyRoadPolygonRows[faceIndex];
    if (!polygon) polygon = difficultyRoadPolygonRows[faceIndex] = [];
    polygon.length = points.length;
    for (let index = 0; index < points.length; index++) {
      let screen = polygon[index];
      if (!screen) screen = polygon[index] = { x: 0, y: 0 };
      project(points[index]!, screen);
    }
    roadPolygons[faceIndex] = polygon;
  }
  difficultyLabelInputsScratch.length = labels.length;
  for (let index = 0; index < labels.length; index++) {
    const label = labels[index]!;
    let entry = difficultyLabelInputsScratch[index];
    if (!entry) entry = difficultyLabelInputsScratch[index] = { text: undefined, point: { x: 0, y: 0 } };
    entry.text = label.text;
    project(label.point!, entry.point);
  }
  const layout = layoutDifficultyLabels({
    labels: difficultyLabelInputsScratch,
    roadPolygons,
    width,
    height,
    reserved,
    fontSize,
    unit,
    measureText: (text) => (typeof ctx.measureText === "function" ? ctx.measureText(text) : { width: undefined }),
  });
  const lineColor = light ? "#185aacb8" : "#66d4fa80";
  const boxFill = light ? "#fffffff2" : "#101b2be8";
  const boxStroke = light ? "#b9d3ef" : "#8fe3ff55";
  const textColor = light ? "#123a55" : "#83dfff";
  const labelFont = `600 ${fontSize}px sans-serif`;
  const leaderLineWidth = Math.max(0.65, 0.75 * unit);
  const boxLineWidth = Math.max(0.5, 0.6 * unit);
  ctx.font = labelFont;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let labelIndex = 0; labelIndex < layout.labels.length; labelIndex++) {
    const placed = layout.labels[labelIndex]!;
    ctx.beginPath();
    ctx.moveTo(placed.line.x1, placed.line.y1);
    ctx.lineTo(placed.line.x2, placed.line.y2);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = leaderLineWidth;
    ctx.stroke();
    roundedRectPath(ctx, placed.box.x, placed.box.y, placed.box.width, placed.box.height, 3 * unit);
    ctx.fillStyle = boxFill;
    ctx.fill();
    ctx.strokeStyle = boxStroke;
    ctx.lineWidth = boxLineWidth;
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.fillText(placed.text ?? "", placed.box.x + placed.box.width / 2, placed.box.y + placed.box.height / 2);
    ctx.beginPath();
    ctx.arc(placed.anchor.x, placed.anchor.y, 1.6 * unit, 0, TAU);
    ctx.fillStyle = lineColor;
    ctx.fill();
  }
  if (layout.fallback.length) {
    const radius = 5.4 * unit;
    const fallbackFill = light ? "#fffffff2" : "#101b2be8";
    const fallbackStroke = light ? "#185aac" : "#8fe3ff";
    const fallbackLineWidth = Math.max(0.6, 0.65 * unit);
    ctx.font = `700 ${6.5 * unit}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let itemIndex = 0; itemIndex < layout.fallback.length; itemIndex++) {
      const item = layout.fallback[itemIndex]!;
      const point = item.point!;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, TAU);
      ctx.fillStyle = fallbackFill;
      ctx.fill();
      ctx.strokeStyle = fallbackStroke;
      ctx.lineWidth = fallbackLineWidth;
      ctx.stroke();
      ctx.fillStyle = fallbackStroke;
      ctx.fillText(String(item.number), point.x, point.y + 0.3 * unit);
    }
    const legendFont = 8 * unit;
    const lineHeight = 12 * unit;
    const measure = ctx.measureText ? (text: string) => ctx.measureText(text) : null;
    const legendLabels: string[] = [];
    for (let itemIndex = 0; itemIndex < layout.fallback.length; itemIndex++) {
      const item = layout.fallback[itemIndex]!;
      legendLabels.push(`${item.number}. ${item.text}`);
    }
    let legendWidth = 0;
    for (let legendIndex = 0; legendIndex < legendLabels.length; legendIndex++) {
      const label = legendLabels[legendIndex]!;
      const width = measureLabelWidth(measure, label, legendFont) + 14 * unit;
      if (width > legendWidth) legendWidth = width;
    }
    const legendHeight = layout.fallback.length * lineHeight + 7 * unit;
    const legendX = 8 * unit;
    const legendY = height - legendHeight - (options.disclaimer ? 46 * unit : 8 * unit);
    roundedRectPath(ctx, legendX, legendY, legendWidth, legendHeight, 5 * unit);
    ctx.fillStyle = boxFill;
    ctx.fill();
    ctx.strokeStyle = boxStroke;
    ctx.lineWidth = Math.max(0.5, 0.6 * unit);
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.font = `600 ${legendFont}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let index = 0; index < legendLabels.length; index++) {
      ctx.fillText(legendLabels[index]!, legendX + 6 * unit, legendY + 5 * unit + index * lineHeight);
    }
  }
}

export function layoutBounds(layout: KLLayout): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const includePoint = (point: Point | undefined) => {
    if (!point || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) return;
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  };
  const modules = layout.modules || [];
  for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
    const piece = modules[moduleIndex]!;
    const boundaries = piece.boundaries || [];
    for (let boundaryIndex = 0; boundaryIndex < boundaries.length; boundaryIndex++) {
      const boundary = boundaries[boundaryIndex]!;
      for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) includePoint(boundary[pointIndex]);
    }
    const centerline = piece.centerline || [];
    for (let pointIndex = 0; pointIndex < centerline.length; pointIndex++) includePoint(centerline[pointIndex]);
    includePoint(piece.inlet);
    includePoint(piece.outlet);
  }
  return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : { minX: -1, maxX: 1, minY: -1, maxY: 1 };
}

export function createFitTransform(width: number, height: number, bounds: Bounds, padding = 0.06): KLTransform {
  const padX = width * padding;
  const padY = height * padding;
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  const scale = Math.max(0.01, Math.min((width - 2 * padX) / spanX, (height - 2 * padY) / spanY));
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const offsetX = width / 2 - centerX * scale;
  const offsetY = height / 2 - centerY * scale;
  return {
    scale,
    toScreen: (point) => ({ x: offsetX + point.x * scale, y: offsetY + point.y * scale }),
    writeScreen: (point, out) => {
      out.x = offsetX + point.x * scale;
      out.y = offsetY + point.y * scale;
    },
    toWorld: (point) => ({ x: (point.x - offsetX) / scale, y: (point.y - offsetY) / scale }),
  };
}
function drawRoadEdges(
  ctx: CanvasRenderingContext2D,
  left: Point[],
  right: Point[],
  transform: KLTransform,
  strokeStyle = "#8F8C86",
  hideStart = false,
  hideEnd = false,
): void {
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1;
  tracePath(ctx, left, transform);
  ctx.stroke();
  tracePath(ctx, right, transform);
  ctx.stroke();
  if (!hideStart) {
    traceSegment(ctx, left[0]!, right[0]!, transform);
    ctx.stroke();
  }
  if (!hideEnd) {
    traceSegment(ctx, left[left.length - 1]!, right[right.length - 1]!, transform);
    ctx.stroke();
  }
}

const colorCache = new WeakMap<object, string[]>();
/** start 模块逐段四边形只临时使用，复用同一数组避免每段分配。 */
const startQuadScratch: Point[] = [];
/** 渐变色标中点只在单次插值内使用，跨段复用避免每段分配一个屏幕点。 */
const gradientMidpointScratch: ScreenPoint = { x: 0, y: 0 };
const gradientMidpointWorldScratch: Point = { x: 0, y: 0 };
const gradientStartScratch: ScreenPoint = { x: 0, y: 0 };
const gradientEndScratch: ScreenPoint = { x: 0, y: 0 };
const connectionInletScratch: ScreenPoint = { x: 0, y: 0 };
const connectionOutletScratch: ScreenPoint = { x: 0, y: 0 };
/** 三面轮廓分隔线的两处比例固定，提到模块常量免逐网格分配数组。 */
const THREE_FACE_FRACTIONS = [1 / 3, 2 / 3] as const;
/** 渐变缓存只在单帧内有效：复用同一个 Map，避免每帧分配。 */
const gradientScratch = new Map<string, CanvasGradient | null>();
/** 多选高亮 id 列表来自逐帧复用的数组；用同帧清空的 Set 容器避免每帧分配新 Set。 */
const replacementIdsScratch = new Set<string>();
const slopeShapeCache = new WeakMap<object, Def["databaseShape"]>();

function slopeShapeOf(shape: Def["databaseShape"]): Def["databaseShape"] | null {
  if (shape.key !== "local-small-ba" && shape.key !== "local-ab") return null;
  const cached = slopeShapeCache.get(shape);
  if (cached) return cached;
  const slopeShape = { ...shape, peak: shape.key === "local-ab" ? 100 : 75 };
  slopeShapeCache.set(shape, slopeShape);
  return slopeShape;
}

function getBandColors(shape: Def["databaseShape"], laneShape: { left: Point[]; right: Point[] }, mesh: Mesh): string[] {
  const segmentCount = mesh.left.length - 1;
  const slopeShape = slopeShapeOf(shape);
  const startRatio = shape.key === "start" ? mesh.laneIndex / Math.max(1, shape.lanes.length - 1) : null;
  const colors: string[] = new Array(segmentCount);
  for (let index = 0; index < segmentCount; index++) {
    const segment = index + 1;
    if (slopeShape) {
      const scaledFirst = ((segment - 1) / segmentCount) * 96;
      const scaledSecond = (segment / segmentCount) * 96;
      const ratioFirst = scaledFirst <= 39 ? scaledFirst / 39 : scaledFirst <= 63 ? 1 - (0.6 * (scaledFirst - 39)) / 24 : 0.4 - (0.4 * (scaledFirst - 63)) / 33;
      const ratioSecond = scaledSecond <= 39 ? scaledSecond / 39 : scaledSecond <= 63 ? 1 - (0.6 * (scaledSecond - 39)) / 24 : 0.4 - (0.4 * (scaledSecond - 63)) / 33;
      const first = (Math.round(slopeShape.peak! * ratioFirst * 1e3) / 1e3) * 0.12;
      const second = (Math.round(slopeShape.peak! * ratioSecond * 1e3) / 1e3) * 0.12;
      colors[index] = surfaceColors.surfaceColor(
        slopeShape,
        (first + second) / 2 / 0.12,
        (segment - 0.5) / segmentCount,
      );
      continue;
    }
    const height =
      ((laneShape.left[segment - 1]!.z || 0) + (laneShape.left[segment]!.z || 0) + (laneShape.right[segment]!.z || 0) + (laneShape.right[segment - 1]!.z || 0)) /
        4 /
        0.12 +
      (shape.originZ || 0);
    colors[index] = surfaceColors.surfaceColor(shape, height, startRatio ?? (segment - 0.5) / segmentCount);
  }
  return colors;
}

export function drawTrack2DBase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  defs: TrackMeta,
  trackMeta: TrackMeta,
  options: KLDraw2DOptions = {},
): KLTransform {
  const transform =
    options.transform || createCanvasTransform(width, height, options.zoom, options.viewport, options.displayScale);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#e8edf3";
  ctx.lineWidth = 0.7;
  if (options.showGrid !== false) {
    const spacing = 48 * Math.max(0.05, Math.min(width / 520, height / 460));
    const offsetX = ((width / 2 + (options.viewport?.x || 0)) % spacing + spacing) % spacing;
    const offsetY = ((height / 2 + (options.viewport?.y || 0)) % spacing + spacing) % spacing;
    ctx.beginPath();
    for (let x = offsetX; x < width; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = offsetY; y < height; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }
  const layoutModules = layout.modules || [];
  let ports = layoutPortsCache.get(layout);
  if (!ports) {
    const connected = new Set<string>();
    const incoming = new Set<string>();
    const outgoing = new Set<string>();
    const layoutConnections = layout.connections || [];
    for (let connectionIndex = 0; connectionIndex < layoutConnections.length; connectionIndex++) {
      const connection = layoutConnections[connectionIndex]!;
      if (!connection.connected) continue;
      connected.add(`${connection.from}:${connection.fromPort || "outlet"}`);
      connected.add(`${connection.to}:${connection.toPort || "inlet"}`);
      incoming.add(connection.to);
      outgoing.add(connection.from);
    }
    const cliffs = findVisuallyJoinedCliffPorts(layout.modules, layout.meshes);
    const inletKeys = new Map<string, string>();
    const outletKeys = new Map<string, string>();
    for (let moduleIndex = 0; moduleIndex < layoutModules.length; moduleIndex++) {
      const piece = layoutModules[moduleIndex]!;
      inletKeys.set(piece.id, `${piece.id}:inlet`);
      outletKeys.set(piece.id, `${piece.id}:outlet`);
    }
    ports = {
      connected,
      cliffs,
      incoming,
      outgoing,
      inletKeys,
      outletKeys,
    };
    layoutPortsCache.set(layout, ports);
  }
  const connectedPorts = ports.connected;
  const cliffPorts = ports.cliffs;
  const inletKey = (moduleId: string): string => ports!.inletKeys.get(moduleId) ?? `${moduleId}:inlet`;
  const outletKey = (moduleId: string): string => ports!.outletKeys.get(moduleId) ?? `${moduleId}:outlet`;
  let moduleById = moduleByIdCache.get(layout);
  if (!moduleById) {
    moduleById = new Map<string, Module>();
    for (let moduleIndex = 0; moduleIndex < layoutModules.length; moduleIndex++) {
      const module = layoutModules[moduleIndex]!;
      moduleById.set(module.id, module as Module);
    }
    moduleByIdCache.set(layout, moduleById);
  }
  gradientScratch.clear();
  const gradients = gradientScratch;
  const excluded = options.excludeModuleId;
  const lowDetail = Number(options.zoom || 1) <= 0.5;
  let replacementIds: Set<string> | null = null;
  if (options.replacementTargetIds?.length) {
    replacementIds = replacementIdsScratch;
    replacementIds.clear();
    for (let idIndex = 0; idIndex < options.replacementTargetIds.length; idIndex++) replacementIds.add(options.replacementTargetIds[idIndex]!);
  }
  for (let moduleIndex = 0; moduleIndex < layoutModules.length; moduleIndex++) {
    const piece = layoutModules[moduleIndex]!;
    if (piece.id === excluded || !isRainbowModule(piece as Module)) continue;
    const selected = piece.id === options.selectedModuleId;
    const replacement = replacementIds?.has(piece.id) ?? false;
    if (!selected && !replacement) continue;
    drawModuleOutline(ctx, layout, piece as Module, transform, {
      lineDash: replacement ? REPLACEMENT_DASH : null,
      lineWidth: selected ? 5 : 4.5,
    });
  }
  const visibleMeshes = orderedVisibleMeshes(layout, moduleById);
  for (let meshIndex = 0; meshIndex < visibleMeshes.length; meshIndex++) {
    const mesh = visibleMeshes[meshIndex]!;
    if (mesh.moduleId === excluded) continue;
    const piece = moduleById.get(mesh.moduleId);
    const meta = piece && trackMeta[piece.catalogId];
    if (piece?.databaseShape?.key === "rainbow-changer" && piece.databaseShape.lanes.length === 3) {
      traceMeshOutline(ctx, mesh.left, mesh.right, transform, true);
      ctx.fillStyle = mesh.laneIndex === 2 ? "#FFBF00" : "#F7F6F2";
      ctx.fill();
      drawRoadEdges(ctx, mesh.left, mesh.right, transform, "#898C8E", connectedPorts.has(inletKey(mesh.moduleId)), connectedPorts.has(outletKey(mesh.moduleId)));
      continue;
    }
    if (piece?.databaseShape) {
      const shape = piece.databaseShape;
      const laneShape = shape.lanes[mesh.laneIndex];
      if (!laneShape) continue;
      if (shape.kind === "cliff") {
        if (mesh.laneIndex !== 0) continue;
        const meshes = laneSortedMeshes(layout, piece);
        const firstLeft = meshes[0]?.left || piece.boundaries[0]!;
        const lastRight = meshes[meshes.length - 1]?.right || piece.boundaries[piece.boundaries.length - 1]!;
        traceMeshOutline(ctx, firstLeft, lastRight, transform, true);
        ctx.fillStyle = "#E65459";
        ctx.fill();
        drawRoadEdges(ctx, firstLeft, lastRight, transform, "#9B494B", connectedPorts.has(inletKey(piece.id)) || cliffPorts.has(inletKey(piece.id)), connectedPorts.has(outletKey(piece.id)) || cliffPorts.has(outletKey(piece.id)));
        continue;
      }
      const segmentCount = mesh.left.length - 1;
      let colors = colorCache.get(laneShape);
      if (!colors) {
        colors = getBandColors(shape, laneShape, mesh);
        colorCache.set(laneShape, colors);
      }
      const colorAt = (segment: number) => colors![segment - 1]!;
      if (isAngleSlopeCatalogId(piece.catalogId) && typeof ctx.createLinearGradient === "function") {
        if (!gradients.has(piece.id)) {
          const writeEndpoint = transform.writeScreen;
          let gradientStart: ScreenPoint;
          let gradientEnd: ScreenPoint;
          if (writeEndpoint) {
            writeEndpoint(mesh.left[0]!, gradientStartScratch);
            writeEndpoint(mesh.left[mesh.left.length - 1]!, gradientEndScratch);
            gradientStart = gradientStartScratch;
            gradientEnd = gradientEndScratch;
          } else {
            gradientStart = transform.toScreen(mesh.left[0]!);
            gradientEnd = transform.toScreen(mesh.left[mesh.left.length - 1]!);
          }
          const gradient = ctx.createLinearGradient(gradientStart.x, gradientStart.y, gradientEnd.x, gradientEnd.y);
          if (gradient && typeof gradient.addColorStop === "function") {
            const dx = gradientEnd.x - gradientStart.x;
            const dy = gradientEnd.y - gradientStart.y;
            const lengthSq = dx * dx + dy * dy;
            const writeScreen = transform.writeScreen;
            for (let segment = 1; segment <= segmentCount; segment++) {
              gradientMidpointWorldScratch.x = (mesh.left[segment - 1]!.x + mesh.left[segment]!.x) / 2;
              gradientMidpointWorldScratch.y = (mesh.left[segment - 1]!.y + mesh.left[segment]!.y) / 2;
              let midpoint: ScreenPoint;
              if (writeScreen) {
                writeScreen(gradientMidpointWorldScratch, gradientMidpointScratch);
                midpoint = gradientMidpointScratch;
              } else {
                midpoint = transform.toScreen(gradientMidpointWorldScratch);
              }
              const ratio = lengthSq ? ((midpoint.x - gradientStart.x) * dx + (midpoint.y - gradientStart.y) * dy) / lengthSq : 0;
              gradient.addColorStop(Math.max(0, Math.min(1, ratio)), colorAt(segment));
            }
            gradients.set(piece.id, gradient);
          } else {
            gradients.set(piece.id, null);
          }
        }
        const gradient = gradients.get(piece.id);
        if (gradient) {
          traceMeshOutline(ctx, mesh.left, mesh.right, transform, true);
          ctx.fillStyle = gradient;
          ctx.fill();
          drawRoadEdges(ctx, mesh.left, mesh.right, transform, undefined, connectedPorts.has(inletKey(piece.id)), connectedPorts.has(outletKey(piece.id)));
          continue;
        }
      }
      const hideStart = connectedPorts.has(inletKey(mesh.moduleId));
      const hideEnd = connectedPorts.has(outletKey(mesh.moduleId));
      for (let segment = 1; segment < mesh.left.length; ) {
        const color = colorAt(segment);
        if (shape.key !== "start") {
          let last = segment;
          while (last + 1 < mesh.left.length && colorAt(last + 1) === color) last++;
          const first = segment - 1;
          traceMeshOutline(ctx, mesh.left, mesh.right, transform, true, first, last + 1);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 0.7;
          const drawStartStroke = hideStart && first === 0;
          const drawEndStroke = hideEnd && last === segmentCount;
          if (drawStartStroke || drawEndStroke) {
            ctx.beginPath();
            traceSimplifiedPath(ctx, mesh.left, transform, first, last + 1);
            traceSimplifiedPath(ctx, mesh.right, transform, first, last + 1);
            if (!drawEndStroke) appendSegment(ctx, mesh.left[last]!, mesh.right[last]!, transform);
            if (!drawStartStroke) appendSegment(ctx, mesh.left[first]!, mesh.right[first]!, transform);
            ctx.stroke();
          } else {
            ctx.stroke();
          }
          segment = last + 1;
        } else {
          startQuadScratch[0] = mesh.left[segment - 1]!;
          startQuadScratch[1] = mesh.left[segment]!;
          startQuadScratch[2] = mesh.right[segment]!;
          startQuadScratch[3] = mesh.right[segment - 1]!;
          tracePath(ctx, startQuadScratch, transform, true);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 0.7;
          ctx.stroke();
          segment++;
        }
      }
      if (roadPrintLabelsFor(piece.catalogId)) {
        ctx.beginPath();
        let cache = roadPrintCache.get(layout);
        if (!cache) {
          cache = new Map();
          roadPrintCache.set(layout, cache);
        }
        if (!cache.has(piece.id)) {
          cache.set(
            piece.id,
            roadPrintFaces(
              piece.catalogId,
              laneSortedMeshes(layout, piece),
            ) as Array<{ laneIndex: number; points: Point[]; text: string }>,
          );
        }
        const printFaces = cache.get(piece.id)!;
        for (let faceIndex = 0; faceIndex < printFaces.length; faceIndex++) {
          const face = printFaces[faceIndex]!;
          if (face.laneIndex !== mesh.laneIndex) continue;
          const printPoint = roadPrintPointScratch;
          const write = transform.writeScreen;
          for (let pointIndex = 0; pointIndex < face.points.length; pointIndex++) {
            if (write) write(face.points[pointIndex]!, printPoint);
            else {
              const at = transform.toScreen(face.points[pointIndex]!);
              printPoint.x = at.x;
              printPoint.y = at.y;
            }
            if (pointIndex) ctx.lineTo(printPoint.x, printPoint.y);
            else ctx.moveTo(printPoint.x, printPoint.y);
          }
          ctx.closePath();
        }
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.fill();
      }
      drawRoadEdges(ctx, mesh.left, mesh.right, transform, undefined, connectedPorts.has(inletKey(mesh.moduleId)), connectedPorts.has(outletKey(mesh.moduleId)));
      if (shape.profileStyle === "three-faces") {
        for (let fractionIndex = 0; fractionIndex < THREE_FACE_FRACTIONS.length; fractionIndex++) {
          const fraction = THREE_FACE_FRACTIONS[fractionIndex]!;
          const index = Math.round(fraction * (mesh.left.length - 1));
          traceSegment(ctx, mesh.left[index]!, mesh.right[index]!, transform);
          ctx.strokeStyle = "#4F5F70";
          ctx.stroke();
        }
      }
      continue;
    }
    if (piece?.catalogId === "crossover") continue;
    traceMeshOutline(ctx, mesh.left, mesh.right, transform, true);
    const bankApproach = Boolean(piece && BANK_APPROACH_IDS.has(piece.catalogId));
    const ramp = Boolean(meta && meta.family === "ramp");
    if (ramp && typeof ctx.createLinearGradient === "function") {
      const writeRampEndpoint = transform.writeScreen;
      let gradientStart: ScreenPoint;
      let gradientEnd: ScreenPoint;
      if (writeRampEndpoint) {
        writeRampEndpoint(piece!.inlet, gradientStartScratch);
        writeRampEndpoint(piece!.outlet, gradientEndScratch);
        gradientStart = gradientStartScratch;
        gradientEnd = gradientEndScratch;
      } else {
        gradientStart = transform.toScreen(piece!.inlet);
        gradientEnd = transform.toScreen(piece!.outlet);
      }
      const gradientKey = `${piece!.id}:${gradientStart.x}:${gradientStart.y}:${gradientEnd.x}:${gradientEnd.y}:${bankApproach}`;
      let gradient = gradients.get(gradientKey) ?? null;
      if (!gradient) {
        gradient = ctx.createLinearGradient(gradientStart.x, gradientStart.y, gradientEnd.x, gradientEnd.y);
        if (gradient) {
          gradient.addColorStop(0, bankApproach ? "#dfa35d" : "#e7d85f");
          gradient.addColorStop(1, "#e9e5df");
        }
        gradients.set(gradientKey, gradient);
      }
      if (gradient) {
        ctx.fillStyle = gradient;
      } else {
        ctx.fillStyle = bankApproach ? "#e9c490" : "#eee39b";
      }
    } else {
      ctx.fillStyle = bankApproach ? "#e9c490" : ramp ? "#eee39b" : "#e9e5df";
    }
    ctx.fill();
    drawRoadEdges(ctx, mesh.left, mesh.right, transform, "#a7a19b", connectedPorts.has(inletKey(mesh.moduleId)), connectedPorts.has(outletKey(mesh.moduleId)));
  }
  const drawModules = layout.modules || [];
  for (let moduleIndex = 0; moduleIndex < drawModules.length; moduleIndex++) {
    const piece = drawModules[moduleIndex]!;
    if (piece.id === excluded || piece.databaseShape?.kind !== "single-side-jump") continue;
    drawRoadEdges(ctx, piece.boundaries[0]!, piece.boundaries[piece.boundaries.length - 1]!, transform, "#898C8E", connectedPorts.has(inletKey(piece.id)), connectedPorts.has(outletKey(piece.id)));
  }
  drawConnectionCaps(ctx, layout, moduleById, transform, trackMeta, excluded);
  drawConnectionSeams(ctx, layout, moduleById, transform, excluded);
  let startBox: Box | null = null;
  const startLineId = defs ? String(defs.startLine) : null;
  for (let moduleIndex = 0; moduleIndex < drawModules.length; moduleIndex++) {
    const piece = drawModules[moduleIndex]!;
    if (piece.id === excluded) continue;
    if (piece.catalogId === "crossover" && !piece.databaseShape) {
      const angle = (piece.pose.angle * Math.PI) / 180;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const originX = piece.pose.x;
      const originY = piece.pose.y;
      const surfaces = crossoverVisual.crossoverSurfaces(Number(defs.laneCount) || 5);
      for (let surfaceIndex = 0; surfaceIndex < surfaces.length; surfaceIndex++) {
        const surface = surfaces[surfaceIndex]!;
        traceTransformedPath(ctx, surface.outline, originX, originY, cosine, sine, transform, true);
        ctx.fillStyle = "#e9e5df";
        ctx.fill();
        ctx.strokeStyle = "#9a948e";
        ctx.lineWidth = 1;
        ctx.stroke();
        for (let boundaryIndex = 1; boundaryIndex + 1 < surface.boundaries.length; boundaryIndex++) {
          const boundary = surface.boundaries[boundaryIndex]!;
          traceTransformedPath(ctx, boundary, originX, originY, cosine, sine, transform);
          ctx.stroke();
        }
      }
    }
    const selected = piece.id === options.selectedModuleId;
    if (replacementIds?.has(piece.id) && !isRainbowModule(piece as Module)) {
      drawModuleOutline(ctx, layout, piece as Module, transform, { lineDash: REPLACEMENT_DASH });
    }
    if (selected) {
      drawModuleOutline(ctx, layout, piece as Module, transform, {
        fillStyle: "#185aac12",
        stroke: !isRainbowModule(piece as Module),
      });
    }
    const virtualStartLine = startLineId === piece.id;
    if (piece.databaseShape?.key === "start") {
      const midpoint = transform.toScreen(piece.centerline[Math.floor(piece.centerline.length / 2)]!);
      ctx.font = "bold 11px sans-serif";
      ctx.fillStyle = "#24405F";
      ctx.textAlign = "center";
      ctx.fillText("Start", midpoint.x, midpoint.y);
      startBox = { x: midpoint.x - 20, y: midpoint.y - 10, width: 40, height: 20 };
    }
    if (virtualStartLine && !piece.databaseShape) {
      const inlet = transform.toScreen(piece.inlet);
      const heading = (piece.inlet.heading || 0) * Math.PI / 180;
      const cosine = Math.cos(heading);
      const sine = Math.sin(heading);
      const normalX = -sine;
      const normalY = cosine;
      const colors = START_LINE_COLORS;
      const halfWidth = (14 * (Number(defs.laneCount) || 5) * transform.scale) / 2;
      const capX = 2 * cosine;
      const capY = 2 * sine;
      const endX = 11 * cosine;
      const endY = 11 * sine;
      for (let index = 0; index < colors.length; index++) {
        const fromOffset = (index * halfWidth * 2) / colors.length - halfWidth;
        const toOffset = ((index + 1) * halfWidth * 2) / colors.length - halfWidth;
        const fromX = inlet.x + normalX * fromOffset + capX;
        const fromY = inlet.y + normalY * fromOffset + capY;
        const toX = inlet.x + normalX * toOffset + capX;
        const toY = inlet.y + normalY * toOffset + capY;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.lineTo(toX + endX, toY + endY);
        ctx.lineTo(fromX + endX, fromY + endY);
        ctx.closePath();
        ctx.fillStyle = colors[index]!;
        ctx.fill();
      }
      const labelOffset = Math.min(50, 46 * transform.scale);
      const labelX = inlet.x + cosine * labelOffset;
      const labelY = inlet.y + sine * labelOffset;
      roundedRectPath(ctx, labelX - 22, labelY - 10, 44, 20, 3);
      ctx.fillStyle = "#fffffff0";
      ctx.fill();
      ctx.fillStyle = "#101b2b";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Start", labelX, labelY);
      startBox = { x: labelX - 22, y: labelY - 10, width: 44, height: 20 };
    }
    if (options.showConnections !== false && !lowDetail) {
      const writePort = transform.writeScreen;
      let inlet: ScreenPoint;
      let outlet: ScreenPoint;
      if (writePort) {
        writePort(piece.inlet, connectionInletScratch);
        writePort(piece.outlet, connectionOutletScratch);
        inlet = connectionInletScratch;
        outlet = connectionOutletScratch;
      } else {
        inlet = transform.toScreen(piece.inlet);
        outlet = transform.toScreen(piece.outlet);
      }
      const hasIncoming = ports.incoming.has(piece.id);
      const hasOutgoing = ports.outgoing.has(piece.id);
      ctx.beginPath();
      ctx.arc(inlet.x, inlet.y, 3.2, 0, TAU);
      ctx.fillStyle = hasIncoming ? "#65758a" : "#185aac";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(outlet.x, outlet.y, 3.2, 0, TAU);
      ctx.fillStyle = hasOutgoing ? "#65758a" : "#185aac";
      ctx.fill();
    }
  }
  if (options.showDifficultyLabels) {
    const scene = difficultyLabelsScene(layout, trackMeta);
    let extraReserved = EMPTY_BOXES;
    if (options.overlay !== false && !options.emptyState) {
      toggleReservedScratch[0] = difficultyToggleBox(width);
      extraReserved = toggleReservedScratch;
    }
    renderDifficultyLabels(
      ctx,
      width,
      height,
      scene,
      (point, out) => {
        if (transform.writeScreen) transform.writeScreen(point, out);
        else {
          const at = transform.toScreen(point);
          out.x = at.x;
          out.y = at.y;
        }
        return out;
      },
      {
        variant: "2d",
        toggleTop: SAVE_BUTTON_TOP,
        startBox: startBox || undefined,
        reserved: options.labelReserved,
        extraReserved,
      },
    );
  }
  if (options.overlay !== false) {
    drawOverlays(ctx, width, height, Boolean(options.emptyState), options.zoom || 1, options.partnerMark || null);
    drawDifficultyToggle(ctx, width, Boolean(options.showDifficultyLabels), { variant: "2d", top: SAVE_BUTTON_TOP });
    if (!options.emptyState) {
      const box = difficultyToggleBox(width);
      roundedRectPath(ctx, box.x, box.y, box.width, box.height, box.height / 2);
      ctx.fillStyle = "#ffffffed";
      ctx.fill();
      ctx.strokeStyle = "#8190a075";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#53647bd1";
      ctx.font = `700 ${10 * box.unit}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("保存图片", box.x + box.width / 2, box.y + box.height / 2 + 0.5 * box.unit);
    }
  }
  return transform;
}
/** 端口封盖的四个屏幕坐标只在单次绘制内使用，跨帧复用避免每帧分配。 */
const capLeftScratch: ScreenPoint = { x: 0, y: 0 };
const capRightScratch: ScreenPoint = { x: 0, y: 0 };
const capFromScratch: ScreenPoint = { x: 0, y: 0 };
const capNextScratch: ScreenPoint = { x: 0, y: 0 };
function drawConnectionCaps(
  ctx: CanvasRenderingContext2D,
  layout: KLLayout,
  moduleById: Map<string, Module>,
  transform: KLTransform,
  trackMeta: TrackMeta,
  excluded?: string,
): void {
  const capLeft = capLeftScratch;
  const capRight = capRightScratch;
  const capFrom = capFromScratch;
  const capNext = capNextScratch;
  const writeScreen = transform.writeScreen;
  const screen = (point: Point, out: ScreenPoint): ScreenPoint => {
    if (writeScreen) writeScreen(point, out);
    else {
      const at = transform.toScreen(point);
      out.x = at.x;
      out.y = at.y;
    }
    return out;
  };
  const connections = layout.connections || [];
  for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
    const connection = connections[connectionIndex]!;
    if (!connection.connected || connection.from === excluded || connection.to === excluded) continue;
    const piece = moduleById.get(connection.to);
    if (!piece) continue;
    const atInlet = (connection.toPort || "inlet") === "inlet";
    const centerline = piece.centerline || [];
    if (centerline.length < 2) continue;
    const endIndex = atInlet ? 0 : centerline.length - 1;
    const nextIndex = atInlet ? 1 : centerline.length - 2;
    const from = screen(centerline[endIndex]!, capFrom);
    const next = screen(centerline[nextIndex]!, capNext);
    const dx = atInlet ? next.x - from.x : from.x - next.x;
    const dy = atInlet ? next.y - from.y : from.y - next.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const normalX = dx / length;
    const normalY = dy / length;
    const radius = 0.75;
    const shape = piece.databaseShape;
    const meshes = meshesForDrawing(layout, piece);
    for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
      const mesh = meshes[meshIndex]!;
      const meshEndIndex = atInlet ? 0 : mesh.left.length - 1;
      const left = screen(mesh.left[meshEndIndex]!, capLeft);
      const right = screen(mesh.right[atInlet ? 0 : mesh.right.length - 1]!, capRight);
      ctx.beginPath();
      ctx.moveTo(left.x - normalX * radius, left.y - normalY * radius);
      ctx.lineTo(left.x + normalX * radius, left.y + normalY * radius);
      ctx.lineTo(right.x + normalX * radius, right.y + normalY * radius);
      ctx.lineTo(right.x - normalX * radius, right.y - normalY * radius);
      ctx.closePath();
      if (shape?.key === "rainbow-changer" && shape.lanes.length === 3) {
        ctx.fillStyle = mesh.laneIndex === 2 ? "#FFBF00" : "#F7F6F2";
      } else if (shape) {
        const lane = shape.lanes[mesh.laneIndex]!;
        const index = atInlet ? 0 : lane.left.length - 1;
        const height = ((lane.left[index]!.z || 0) + (lane.right[index]!.z || 0)) / 2 / 0.12 + (shape.originZ || 0);
        ctx.fillStyle = surfaceColors.surfaceColor(shape, height, atInlet ? 0 : 1);
      } else {
        const meta = trackMeta[piece.catalogId];
        ctx.fillStyle = meta?.family === "ramp" ? "#eee39b" : "#e9e5df";
      }
      ctx.fill();
    }
  }
}

/** 接缝两端的屏幕坐标只在单次绘制内使用，跨帧复用。 */
const seamLeftScratch: ScreenPoint = { x: 0, y: 0 };
const seamRightScratch: ScreenPoint = { x: 0, y: 0 };
function drawConnectionSeams(
  ctx: CanvasRenderingContext2D,
  layout: KLLayout,
  moduleById: Map<string, Module>,
  transform: KLTransform,
  excluded?: string,
): void {
  const seamLeft = seamLeftScratch;
  const seamRight = seamRightScratch;
  const writeScreen = transform.writeScreen;
  const connections = layout.connections || [];
  for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
    const connection = connections[connectionIndex]!;
    if (!connection.connected || connection.from === excluded || connection.to === excluded) continue;
    const piece = moduleById.get(connection.to);
    if (!piece) continue;
    const index = (connection.toPort || "inlet") === "inlet" ? 0 : -1;
    const meshes = meshesForDrawing(layout, piece);
    for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
      const mesh = meshes[meshIndex]!;
      const left = mesh.left[index === 0 ? 0 : mesh.left.length - 1]!;
      const right = mesh.right[index === 0 ? 0 : mesh.right.length - 1]!;
      const leftAt = writeScreen ? (writeScreen(left, seamLeft), seamLeft) : transform.toScreen(left);
      const rightAt = writeScreen ? (writeScreen(right, seamRight), seamRight) : transform.toScreen(right);
      ctx.beginPath();
      ctx.moveTo(leftAt.x, leftAt.y);
      ctx.lineTo(rightAt.x, rightAt.y);
      ctx.strokeStyle = "#8F8C86";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  emptyState: boolean,
  zoom: number,
  partnerMark: CanvasImageSource | null,
): void {
  const unit = width / 375;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const help = { x: width - 14 * unit, y: 24.5 * unit, r: 13 * unit };
  ctx.beginPath();
  ctx.arc(help.x, help.y, help.r, 0, TAU);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e1e8f0";
  ctx.stroke();
  ctx.fillStyle = "#185aac";
  ctx.font = `800 ${15 * unit}px sans-serif`;
  ctx.fillText("?", help.x, help.y + 0.5 * unit);
  if (partnerMark) {
    const markWidth = (170.5 * unit) / 2;
    const markHeight = (45.5 * unit) / 2;
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.drawImage(partnerMark, help.x - help.r - 8 * unit - markWidth, help.y - markHeight / 2, markWidth, markHeight);
    ctx.restore();
  }
  if (emptyState) {
    const size = 58 * unit;
    const x = (width - size) / 2;
    const y = Math.max(48 * unit, (height - 180 * unit) / 2);
    roundedRectPath(ctx, x, y, size, size, 17 * unit);
    ctx.fillStyle = "#f5f9ff";
    ctx.fill();
    ctx.strokeStyle = "#d9e4f5";
    ctx.lineWidth = 1.2 * unit;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, y + size / 2, 12 * unit, 0, TAU);
    ctx.setLineDash([2 * unit, 2 * unit]);
    ctx.strokeStyle = "#8bb2ed";
    ctx.lineWidth = unit;
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
    ctx.beginPath();
    ctx.moveTo(width / 2 - 10 * unit, y + size / 2);
    ctx.lineTo(width / 2 + 10 * unit, y + size / 2);
    ctx.moveTo(width / 2, y + size / 2 - 10 * unit);
    ctx.lineTo(width / 2, y + size / 2 + 10 * unit);
    ctx.strokeStyle = "#185aac";
    ctx.lineWidth = 2.2 * unit;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#101b2b";
    ctx.font = `800 ${16 * unit}px sans-serif`;
    ctx.fillText("画布还是空的", width / 2, y + size + 29 * unit);
    ctx.fillStyle = "#243b5e";
    ctx.font = `700 ${13 * unit}px sans-serif`;
    ctx.fillText("编辑时请注意模块高度", width / 2, y + size + 55 * unit);
    ctx.fillText("高度衔接会影响3D赛道质量", width / 2, y + size + 75 * unit);
    const button = { x: width / 2 - 77 * unit, y: y + size + 92 * unit, w: 154 * unit, h: 32 * unit };
    roundedRectPath(ctx, button.x, button.y, button.w, button.h, 16 * unit);
    ctx.setLineDash([4 * unit, 3 * unit]);
    ctx.strokeStyle = "#8bb2ed";
    ctx.lineWidth = unit;
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
    ctx.fillStyle = "#185aac";
    ctx.font = `700 ${12 * unit}px sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText("点选模块，自动接续赛道", width / 2, button.y + button.h / 2 + 0.5 * unit);
    drawZoomControls(ctx, width, height, zoom);
  } else {
    drawZoomControls(ctx, width, height, zoom);
  }
}
export function drawTrack2DDragPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  _defs: Record<string, Def>,
  _trackMeta: TrackMeta,
  drag?: KLDragPreview,
  options: KLDraw2DOptions = {},
): KLTransform {
  if (options.clear !== false) ctx.clearRect(0, 0, width, height);
  const transform = createCanvasTransform(width, height, options.zoom, options.viewport, options.displayScale);
  if (!drag) return transform;
  let piece: Module | undefined;
  const dragModules = layout.modules || [];
  for (let itemIndex = 0; itemIndex < dragModules.length; itemIndex++) {
    const item = dragModules[itemIndex]!;
    if (item.id === drag.moduleId) {
      piece = item as Module;
      break;
    }
  }
  if (!piece) return transform;
  const deltaX = drag.x - piece.pose.x;
  const deltaY = drag.y - piece.pose.y;
  const shiftPoints = (points: Point[]) => {
    const shifted = new Array<Point>(points.length);
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      shifted[index] = { x: point.x + deltaX, y: point.y + deltaY };
    }
    return shifted;
  };
  const shiftOutline = (left: Point[], right: Point[]) => {
    const shifted: Point[] = [];
    for (let index = 0; index < left.length; index++) {
      const point = left[index]!;
      shifted.push({ x: point.x + deltaX, y: point.y + deltaY });
    }
    for (let index = right.length - 1; index >= 0; index--) {
      const point = right[index]!;
      shifted.push({ x: point.x + deltaX, y: point.y + deltaY });
    }
    return shifted;
  };
  ctx.globalAlpha = 0.62;
  if (isRainbowModule(piece)) {
    const customMeshes = rainbowChangerMeshes(piece);
    const sourceOutlines = rainbowOutlines(layout, piece);
    const outlines = new Array<Point[]>(sourceOutlines.length);
    for (let index = 0; index < sourceOutlines.length; index++) outlines[index] = shiftPoints(sourceOutlines[index]!);
    for (let outlineIndex = 0; outlineIndex < outlines.length; outlineIndex++) {
      const outline = outlines[outlineIndex]!;
      tracePath(ctx, outline, transform, true);
      ctx.strokeStyle = "#185aac";
      ctx.lineWidth = 4.4;
      ctx.stroke();
    }
    for (let index = 0; index < outlines.length; index++) {
      tracePath(ctx, outlines[index]!, transform, true);
      ctx.fillStyle = customMeshes ? (index === 2 ? "#FFBF00" : "#F7F6F2") : "#e9e5df";
      ctx.fill();
    }
    if (customMeshes) {
      for (let meshIndex = 0; meshIndex < customMeshes.length; meshIndex++) {
        const mesh = customMeshes[meshIndex]!;
        drawRoadEdges(ctx, shiftPoints(mesh.left), shiftPoints(mesh.right), transform, "#777d84");
      }
    }
    const raised = new Array<Mesh>();
    if (!customMeshes) {
      const candidateMeshes = meshesForModule(layout, piece);
      for (let meshIndex = 0; meshIndex < candidateMeshes.length; meshIndex++) {
        const mesh = candidateMeshes[meshIndex]!;
        if (meshTopZ(mesh) > 0) raised.push(mesh);
      }
    }
    for (let raisedIndex = 0; raisedIndex + 1 < raised.length; raisedIndex++) {
      const mesh = raised[raisedIndex]!;
      tracePath(ctx, shiftPoints(mesh.right), transform);
      ctx.strokeStyle = "#777d84";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  } else {
    const boundaries = new Array<Point[]>(piece.boundaries.length);
    for (let index = 0; index < piece.boundaries.length; index++) boundaries[index] = shiftPoints(piece.boundaries[index]!);
    tracePath(ctx, shiftOutline(piece.boundaries[0]!, piece.boundaries[piece.boundaries.length - 1]!), transform, true);
    ctx.fillStyle = piece.databaseShape?.key?.startsWith("bank-") ? piece.databaseShape.color || "#e9e5df" : "#e9e5df";
    ctx.fill();
    ctx.strokeStyle = "#185aac";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    for (let boundaryIndex = 1; boundaryIndex + 1 < boundaries.length; boundaryIndex++) {
      const boundary = boundaries[boundaryIndex]!;
      tracePath(ctx, boundary, transform);
      ctx.strokeStyle = "#777d84";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
  const inlet = transform.toScreen({ x: piece.inlet.x + deltaX, y: piece.inlet.y + deltaY });
  const outlet = transform.toScreen({ x: piece.outlet.x + deltaX, y: piece.outlet.y + deltaY });
  if (Number(options.zoom || 1) > 0.5) {
    ctx.beginPath();
    ctx.arc(inlet.x, inlet.y, 3.2, 0, TAU);
    ctx.fillStyle = "#185aac";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(outlet.x, outlet.y, 3.2, 0, TAU);
    ctx.fillStyle = "#185aac";
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return transform;
}

export function track2DSaveImageLayout(width: number, height: number, rails: number) {
  const unit = width / 750;
  const logo = { x: width - 232 * unit, y: 40 * unit, width: 174 * unit, height: 44 * unit };
  const markScale = 45.5 * unit;
  const mark = Number(rails) === 5 ? { x: 24 * unit, y: 40 * unit, width: (682 * markScale) / 182, height: markScale } : null;
  const areaTop = Math.max(logo.y + logo.height, mark ? mark.y + mark.height : 0) + 28;
  return { logo, mark, area: { x: 44, y: areaTop, width: width - 88, height: height - 30 - areaTop } };
}

export function clampPreviewViewport(
  width: number,
  height: number,
  zoom: number,
  requested: { x: number; y: number } = { x: 0, y: 0 },
): ScreenPoint {
  const clampedZoom = Math.max(VIEWPORT_MIN_ZOOM, Math.min(VIEWPORT_MAX_ZOOM, Number(zoom) || VIEWPORT_MIN_ZOOM));
  if (clampedZoom === VIEWPORT_MIN_ZOOM) return { x: 0, y: 0 };
  // 视口尺寸可能来自损坏的画布状态；非有限尺寸会让 maxX/maxY 变成 NaN/Infinity，
  // 使平移坐标污染后续绘制。按无可视区域处理，钳为原点。
  if (!Number.isFinite(width) || !Number.isFinite(height)) return { x: 0, y: 0 };
  const maxX = (width * (clampedZoom - 1)) / 2;
  const maxY = (height * (clampedZoom - 1)) / 2;
  return {
    x: Math.max(-maxX, Math.min(maxX, Number(requested.x) || 0)),
    y: Math.max(-maxY, Math.min(maxY, Number(requested.y) || 0)),
  };
}

interface CrossingZone extends Bounds {
  lower: string;
  upper: string;
}

const crossingMovedScratch: Array<{ moduleId?: string; points: Point[] }> = [];
const crossingRemainingScratch: Array<{ moduleId?: string; points: Point[] }> = [];

export function orderCrossingFaces(
  faces: Array<{ moduleId?: string; points: Point[] }>,
  crossings: CrossingZone[],
): typeof faces {
  if (!crossings || !crossings.length) return faces;
  let ordered = faces;
  const overlapFlags: boolean[] = [];
  for (let zoneIndex = 0; zoneIndex < crossings.length; zoneIndex++) {
    const zone = crossings[zoneIndex]!;
    let lowerIndex = -1;
    let upperIndex = -1;
    const minX0 = zone.minX;
    const maxX0 = zone.maxX;
    const minY0 = zone.minY;
    const maxY0 = zone.maxY;
    const minX3 = zone.minX - 3;
    const maxX3 = zone.maxX + 3;
    const minY3 = zone.minY - 3;
    const maxY3 = zone.maxY + 3;
    overlapFlags.length = ordered.length;
    for (let index = 0; index < ordered.length; index++) {
      const face = ordered[index]!;
      // 交截面可能来自损坏的场景数据；缺点容器或非有限坐标会让排序读
      // length/.x 抛错或把 NaN 当成有效区域，跳过这类面保持其余顺序稳定。
      if (!face || !Array.isArray(face.points)) {
        overlapFlags[index] = false;
        continue;
      }
      const wide = face.points.length === 2;
      const minX = wide ? minX3 : minX0;
      const maxX = wide ? maxX3 : maxX0;
      const minY = wide ? minY3 : minY0;
      const maxY = wide ? maxY3 : maxY0;
      let touching = false;
      for (let pointIndex = 0; pointIndex < face.points.length; pointIndex++) {
        const point = face.points[pointIndex]!;
        if (point && Number.isFinite(point.x) && Number.isFinite(point.y)
          && point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY) {
          touching = true;
          break;
        }
      }
      overlapFlags[index] = touching;
      if (face.moduleId === zone.lower && touching) lowerIndex = index;
      else if (upperIndex < 0 && face.moduleId === zone.upper && touching) upperIndex = index;
    }
    if (upperIndex < 0 || lowerIndex < upperIndex) continue;
    const moved = crossingMovedScratch;
    const remaining = crossingRemainingScratch;
    moved.length = 0;
    remaining.length = 0;
    for (let index = 0; index < ordered.length; index++) {
      const face = ordered[index]!;
      if (index < lowerIndex && face.moduleId === zone.upper && overlapFlags[index]) moved.push(face);
      else remaining.push(face);
      if (index === lowerIndex) {
        for (let movedIndex = 0; movedIndex < moved.length; movedIndex++) remaining.push(moved[movedIndex]!);
        moved.length = 0;
      }
    }
    ordered = remaining.slice();
  }
  return ordered;
}

export const drawDifficultyLabels = renderDifficultyLabels as (...args: unknown[]) => void;

export function drawTrack2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  catalog: TrackMeta,
  options: KLDraw2DOptions = {},
): KLTransform {
  return drawTrack2DBase(ctx, width, height, layout, catalog, {} as TrackMeta, options);
}

export function drawTrack2DPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  catalog: TrackMeta,
  options: KLDraw2DOptions = {},
): KLTransform {
  const transform = createFitTransform(width, height, layoutBounds(layout), options.padding == null ? 0.06 : options.padding);
  return drawTrack2DBase(ctx, width, height, layout, catalog, {} as TrackMeta, {
    ...options,
    transform,
    overlay: false,
    showConnections: false,
    selectedModuleId: "",
    replacementTargetIds: [],
    emptyState: false,
  });
}
