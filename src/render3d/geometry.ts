import { isStartPiece } from "@/core/catalog";
import { LANE_GAP_CM, splitLaneSurfaces, type PieceSamples, type Sample, type TrackLayout } from "@/core/geom";
import type { PieceDef, PieceTone } from "@/core/model/types";
import { TONE_FILL } from "@/render2d/draw";
import { byteToHex, hexToRgb } from "@/lib/color";
import { clamp01 } from "@/lib/math";

/**
 * 3D 建模：把几何内核的采样点拆成一组「面」，再交给渲染器。
 *
 * 拆分方式参考昆仑四驱赛道设计师的建模思路，但我们用 three.js 做真实 3D：
 * - 每条车道是一条独立的路面带（road），车道之间由矮墙分隔；
 * - 矮墙（wall）高 50 mm（田宫护墙规格），墙顶有一条白色细线（rail），车道因此一眼可辨；
 * - 只有赛道最外侧两侧从路面落到地面形成底座（base），桥形模块下面是悬空桥面（underside）加支柱（pillar）；
 * - 配色规则：平路米白；坡道类按本模块的抬升高度从米白渐变到家族色；起点按车道做彩虹色；断崖红色。
 *
 * 坐标换算：世界平面 x/y 单位厘米、高度 z 单位毫米；three.js 的 y 轴向上，
 * 1 单位 = 1 米。因此 (x, y, z) → (x/100, z/1000, -y/100)，俯视时与 2D 画布同向。
 */

/** 赛道板厚度（米）；地面平面放在 -ROAD_THICKNESS，平路也露出板边 */
export const ROAD_THICKNESS = 0.02;

/**
 * 3D 专用的高度视觉放大倍数。真实坡道高差只有 75 mm，在数米见方的场地里
 * 几乎看不出起伏；放大后上坡、下坡、立体交叉才一目了然。
 * 只影响 3D 顶点位置，不改变赛道数据、2D 画布和高度配色。
 */
export const HEIGHT_SCALE = 2;

/** 横坡的横向高差保持真实比例：高度放大只作用于纵向起伏，不拉伸路面自身的倾斜 */
export const ROLL_SCALE = 1;

/** 护墙高度（米）：田宫五轨护墙规格 50 mm */
export const WALL_HEIGHT = 0.05;

/** 护墙厚度（米）：正好填满两条车道之间的间隙，相邻车道之间只有一道墙 */
export const WALL_THICKNESS = LANE_GAP_CM / 100;

/** 标线相对路面的抬升（米），避免共面闪烁 */
const PAINT_LIFT = 0.002;

/** 支柱截面边长（米） */
const PILLAR_SIZE = 0.035;
const PILLAR_HALF = PILLAR_SIZE / 2;
const GROUND_Y = -ROAD_THICKNESS;
/** 桥形模块两侧支柱边缘只在单次遍历使用，跨模块复用避免逐桥分配。 */
const bridgeEdgesScratch: Vec3[] = [];

export type MeshColorMode = "family" | "height";

type Vec3 = [number, number, number];
type RGB = [number, number, number];
/** Values beyond this range become Infinity when stored in Float32Array. */
const MAX_FLOAT32 = 3.4028234663852886e38;

export type FaceType = "road" | "wall" | "rail" | "base" | "underside" | "pillar" | "paint";

/** 一个四边形面：three.js 坐标（米，y 向上） */
export interface Face {
  type: FaceType;
  points: [Vec3, Vec3, Vec3, Vec3];
  /** #rrggbb */
  color: string;
  pieceUid: string;
}

/** 难点模块的标注锚点：模块名称 + 模块最高处上方的一点 */
export interface FaceLabel {
  pieceUid: string;
  text: string;
  anchor: Vec3;
}

export interface FaceBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface TrackFaces {
  faces: Face[];
  labels: FaceLabel[];
  archUids: ReadonlySet<string>;
  /** 所有面的包围盒（米），用于摆放地台与取景 */
  bounds: FaceBounds;
}

/** 一组三角网格的位置、颜色和索引 */
export interface MeshBuffers {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

export interface TrackMesh {
  /** 路面、底座、桥面底板与支柱（不透明） */
  road: MeshBuffers;
  /** 选中的模块路面（单独高亮） */
  selected: MeshBuffers | null;
  /** 车道之间的矮墙 */
  walls: MeshBuffers;
  /** 墙顶白色细线 */
  rails: MeshBuffers;
  /** 起跑线等标线 */
  paint: MeshBuffers;
}

// ---------- 配色（高度锚点与家族色参考昆仑四驱赛道数据库） ----------

/** 全局高度调色板：模块最高路面落在哪一档，就向哪种颜色渐变 */
const HEIGHT_STOPS: [number, string][] = [
  [0, "#F6F5F0"],
  [75, "#65A5EF"],
  [150, "#E4D85B"],
  [300, "#EEA154"],
  [450, "#CBB3ED"],
];

const FAMILY_PALETTE = { yellow: "#E4D85B", purple: "#CBB3ED" } as const;

/** 起点五条车道由左到右依次：白、黄、红、蓝、绿，与 Canvas 视图同源 */
const START_LANE_COLORS = ["#F7F6F2", "#E9D965", "#E97075", "#60A7DE", "#69B890"];

const WALL_GRAY = "#D1D5D5";
const RAIL_WHITE = "#ffffff";
const BASE_GRAY = "#CBD1D0";
const UNDERSIDE_GRAY = "#AEB8BA";
const PILLAR_GRAY = "#9AA5A8";
const CLIFF_RED = "#E65459";
const START_LINE = "#1e293b";
const BASE_COLOR = HEIGHT_STOPS[0]![1].toLowerCase();

/** 常用调色板颜色反复参与混色，缓存解析结果避免每次 parseInt 与数组分配。 */
const RGB_CACHE = new Map<string, RGB>();
const BASE_GRAY_SIDE = darken(BASE_GRAY, 0.86);

/** 颜色来自导入/调试数据，类型可能不是字符串；与 visual-geometry 的 parseColor 一致回退到空串。 */
function safeColorKey(hex: string): string {
  return typeof hex === "string" ? hex : "";
}

function cachedRgb(hex: string): RGB {
  const key = safeColorKey(hex);
  let rgb = RGB_CACHE.get(key);
  if (!rgb) {
    rgb = hexToRgb(key);
    RGB_CACHE.set(key, rgb);
  }
  return rgb;
}

const mixedRgb: RGB = [0, 0, 0];
function mixToHex(a: RGB, b: RGB, ratio: number): string {
  mixedRgb[0] = a[0] + (b[0] - a[0]) * ratio;
  mixedRgb[1] = a[1] + (b[1] - a[1]) * ratio;
  mixedRgb[2] = a[2] + (b[2] - a[2]) * ratio;
  return `#${byteToHex(mixedRgb[0])}${byteToHex(mixedRgb[1])}${byteToHex(mixedRgb[2])}`;
}

/** 两种颜色按比例混合：ratio = 0 得到 a，1 得到 b */
const MIX_CACHE_LIMIT = 4096;
const mixCache = new Map<string, string>();
export function mixColor(a: string, b: string, ratio: number): string {
  const t = Number.isFinite(ratio) ? clamp01(ratio) : 0;
  const key = `${t}\u0000${safeColorKey(a).toLowerCase()}\u0000${safeColorKey(b).toLowerCase()}`;
  const cached = mixCache.get(key);
  if (cached !== undefined) return cached;
  const ca = cachedRgb(a);
  const cb = cachedRgb(b);
  const mixed = mixToHex(ca, cb, t);
  if (mixCache.size >= MIX_CACHE_LIMIT) {
    const oldest = mixCache.keys().next().value;
    if (oldest !== undefined) mixCache.delete(oldest);
  }
  mixCache.set(key, mixed);
  return mixed;
}

function darken(hex: string, factor: number): string {
  const rgb = cachedRgb(hex);
  return `#${byteToHex(rgb[0] * factor)}${byteToHex(rgb[1] * factor)}${byteToHex(rgb[2] * factor)}`;
}

/** 全局调色板：在相邻锚点之间线性插值 */
function paletteAt(heightMm: number): string {
  const count = HEIGHT_STOPS.length;
  if (heightMm <= HEIGHT_STOPS[0]![0]) return HEIGHT_STOPS[0]![1];
  for (let i = 1; i < count; i++) {
    const [z0, c0] = HEIGHT_STOPS[i - 1]!;
    const [z1, c1] = HEIGHT_STOPS[i]!;
    if (heightMm <= z1) return mixColor(c0, c1, (heightMm - z0) / (z1 - z0));
  }
  return HEIGHT_STOPS[count - 1]![1];
}

/** 起点模块：按车道位置在六色彩虹里取色 */
export function startLaneColor(lane: number, laneCount: number): string {
  // 赛道数据/调试输入可能给出非有限或越界的车道索引；直接索引颜色表会抛错，
  // 钳到合法区间后仍返回可渲染的端点色，正常车道取值不变。
  const rawPosition = ((START_LANE_COLORS.length - 1) * lane) / Math.max(1, laneCount - 1);
  const position = Number.isFinite(rawPosition)
    ? Math.max(0, Math.min(START_LANE_COLORS.length - 1, rawPosition))
    : 0;
  const index = Math.min(START_LANE_COLORS.length - 2, Math.floor(position));
  return mixColor(START_LANE_COLORS[index]!, START_LANE_COLORS[index + 1]!, position - index);
}

/**
 * 模块某个高度处的路面颜色。
 * heightMm 是相对本模块入口的抬升高度，peakMm 是本模块的最高抬升；
 * 平路（peak 为 0）始终米白，坡道从入口的米白渐变到峰值的家族色。
 */
export function roadColor(
  def: PieceDef,
  tone: PieceTone,
  mode: MeshColorMode,
  heightMm: number,
  peakMm: number,
  lane: number,
  laneCount: number,
): string {
  // 模块定义可能来自损坏的导入数据；缺 id/height 时按普通平路取色，不让整条赛道构建中断。
  const id: string = typeof def?.id === "string" ? def.id : "";
  const heightKind: unknown = def?.height?.kind;
  // 起点彩虹是语义标识，与 Canvas 一致：家族色模式也不覆盖
  if (isStartPiece(id)) return startLaneColor(lane, laneCount);
  // tone 可能来自损坏的导入数据；直接索引会返回 undefined，原型链键甚至取出函数。
  if (mode === "family") {
    return Object.prototype.hasOwnProperty.call(TONE_FILL, tone) ? TONE_FILL[tone as PieceTone]! : TONE_FILL.base;
  }
  if (heightKind === "drop") return CLIFF_RED;
  if (peakMm <= 0) return BASE_COLOR;
  const family = tone === "slope" || tone === "bank" ? "yellow" : id === "rainbow-changer" ? "purple" : null;
  const target = family ? FAMILY_PALETTE[family] : paletteAt(peakMm);
  return mixColor(BASE_COLOR, target, clamp01(heightMm / peakMm));
}

// ---------- 采样点 → three.js 坐标 ----------

type EdgeSample = Pick<Sample, "x" | "y" | "z" | "roll" | "lateralOffsetCm">;

/** 采样点参与 3D 顶点计算的字段必须有限；损坏的导入数据不能生成非有限顶点。 */
function isFiniteSample(sample: Sample): boolean {
  const lateralOffsetCm = sample.lateralOffsetCm;
  return (
    Number.isFinite(sample.x) &&
    Number.isFinite(sample.y) &&
    Number.isFinite(sample.z) &&
    Number.isFinite(sample.roll) &&
    Number.isFinite(sample.heading) &&
    (lateralOffsetCm === undefined || Number.isFinite(lateralOffsetCm))
  );
}

function isFloat32Coordinate(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= MAX_FLOAT32;
}

function hasFiniteSamples(samples: readonly Sample[] | undefined): boolean {
  return Array.isArray(samples) && samples.every(isFiniteSample);
}

function hasFinitePieceSamples(samples: PieceSamples): boolean {
  if (!hasFiniteSamples(samples.centerline) || !hasFiniteSamples(samples.left) || !hasFiniteSamples(samples.right)) {
    return false;
  }
  const surfaces = samples.surfaces;
  return (
    surfaces === undefined ||
    (Array.isArray(surfaces) &&
      surfaces.every(
        (surface) =>
          surface !== null &&
          typeof surface === "object" &&
          hasFiniteSamples(surface.centerline) && hasFiniteSamples(surface.left) && hasFiniteSamples(surface.right),
      ))
  );
}

/** 横坡 roll 取值有限；同一角度的弧度换算在整条赛道构建中复用。 */
const rollSinCache = new Map<number, number>();
function rollSin(roll: number): number {
  if (!Number.isFinite(roll)) return 0;
  const radians = (roll * Math.PI) / 180;
  if (!Number.isFinite(radians)) return 0;
  let value = rollSinCache.get(roll);
  if (value === undefined) {
    value = Math.sin(radians);
    if (rollSinCache.size < 512) rollSinCache.set(roll, value);
  }
  return value;
}

/**
 * 车道带内（或带外）的一个点。
 * left / right 是这条车道的左、右边缘采样点；ratio 0 = 右边缘，1 = 左边缘，
 * 超出 0～1 用于生成墙体；lift 是相对该点路面的抬升（米）。
 * 纵向高度按 HEIGHT_SCALE 放大，横坡的横向高差保持真实比例。
 */
function pointAt(left: EdgeSample, right: EdgeSample, ratio: number, halfWidthCm: number, lift: number, custom = false): Vec3 {
  const x = right.x + (left.x - right.x) * ratio;
  const y = right.y + (left.y - right.y) * ratio;
  const rightOffset = right.lateralOffsetCm ?? 0;
  const lateralCm = custom
    ? rightOffset + ((left.lateralOffsetCm ?? 0) - rightOffset) * ratio
    : rightOffset + (ratio * 2 - 1) * halfWidthCm;
  const z = right.z + (left.z - right.z) * ratio;
  const bankMm = lateralCm * 10 * rollSin(right.roll);
  const height = (z / 1000) * HEIGHT_SCALE + (bankMm / 1000) * ROLL_SCALE + lift;
  return [x / 100, height, -y / 100];
}

/** 把一个点垂直投到地面 */
function toGround(p: Vec3): Vec3 {
  return [p[0], -ROAD_THICKNESS, p[2]];
}

/** 把一个点垂直下移一段距离 */
function lower(p: Vec3, distance: number): Vec3 {
  return [p[0], p[1] - distance, p[2]];
}

/** 采样点处的横向高差（毫米，不放大） */
function bankMmAt(sample: EdgeSample): number {
  return (sample.lateralOffsetCm ?? 0) * 10 * rollSin(sample.roll);
}

/** 一面墙的横向范围：ratio 从 r0（靠右）到 r1（靠左） */
interface WallSpan {
  r0: number;
  r1: number;
  /** 是否是赛道最外侧：外侧要从路面落到地面形成底座 */
  outer: boolean;
  /** 外侧竖直面在 r0 还是 r1 上 */
  outerSide: 0 | 1;
}

// ---------- 面生成 ----------

function pushFace(faces: Face[], type: FaceType, points: [Vec3, Vec3, Vec3, Vec3], color: string, pieceUid: string): void {
  faces.push({ type, points, color, pieceUid });
}

/** 在一段采样区间上生成一面墙：内外两个竖直面 + 白色顶面；外侧墙再追加落到地面的底座 */
function addWall(
  faces: Face[],
  span: WallSpan,
  left: EdgeSample,
  right: EdgeSample,
  nextLeft: EdgeSample,
  nextRight: EdgeSample,
  halfWidthCm: number,
  wallColor: string,
  pieceUid: string,
): void {
  const { r0, r1, outer, outerSide } = span;
  const bottomI0 = pointAt(left, right, r0, halfWidthCm, 0);
  const bottomI1 = pointAt(left, right, r1, halfWidthCm, 0);
  const bottomJ0 = pointAt(nextLeft, nextRight, r0, halfWidthCm, 0);
  const bottomJ1 = pointAt(nextLeft, nextRight, r1, halfWidthCm, 0);
  const topI0: Vec3 = [bottomI0[0], bottomI0[1] + WALL_HEIGHT, bottomI0[2]];
  const topI1: Vec3 = [bottomI1[0], bottomI1[1] + WALL_HEIGHT, bottomI1[2]];
  const topJ0: Vec3 = [bottomJ0[0], bottomJ0[1] + WALL_HEIGHT, bottomJ0[2]];
  const topJ1: Vec3 = [bottomJ1[0], bottomJ1[1] + WALL_HEIGHT, bottomJ1[2]];

  // 两个竖直面
  pushFace(faces, "wall", [bottomI0, topI0, topJ0, bottomJ0], wallColor, pieceUid);
  pushFace(faces, "wall", [bottomI1, bottomJ1, topJ1, topI1], wallColor, pieceUid);
  // 顶面白色细线
  pushFace(faces, "rail", [topI1, topI0, topJ0, topJ1], RAIL_WHITE, pieceUid);

  if (!outer) return;
  // 底座：从路面一直落到地面。抬高的模块因此露出整段侧面，坡道成为实心楔形。
  const sideColor = BASE_GRAY_SIDE;
  const outerBottomI = outerSide === 0 ? bottomI0 : bottomI1;
  const outerBottomJ = outerSide === 0 ? bottomJ0 : bottomJ1;
  pushFace(faces, "base", [outerBottomI, toGround(outerBottomI), toGround(outerBottomJ), outerBottomJ], sideColor, pieceUid);
}

/** 一根落到地面的方柱，截面按行进方向摆正 */
function addPillar(faces: Face[], center: Vec3, headingRad: number, pieceUid: string): void {
  const cos = Math.cos(headingRad);
  const sin = Math.sin(headingRad);
  // 行进方向 d 与横向 n（three 坐标里世界 y 取反）
  const dx = cos;
  const dz = -sin;
  const nx = -sin;
  const nz = -cos;
  const centerX = center[0];
  const centerY = center[1];
  const centerZ = center[2];
  const half = PILLAR_HALF;
  const top: Vec3[] = [
    [centerX + (dx + nx) * half, centerY, centerZ + (dz + nz) * half],
    [centerX + (dx - nx) * half, centerY, centerZ + (dz - nz) * half],
    [centerX - (dx + nx) * half, centerY, centerZ - (dz + nz) * half],
    [centerX - (dx - nx) * half, centerY, centerZ - (dz - nz) * half],
  ];
  for (let i = 0; i < 4; i++) {
    const a = top[i]!;
    const b = top[(i + 1) % 4]!;
    pushFace(faces, "pillar", [a, [a[0], GROUND_Y, a[2]], [b[0], GROUND_Y, b[2]], b], PILLAR_GRAY, pieceUid);
  }
}

/** 从赛道布局生成全部面 */
/** 面集合缓存：layout 不可变，切换视图重挂载时复用，避免重复构建上万面 */
const facesCache = new WeakMap<TrackLayout, Map<MeshColorMode, TrackFaces>>();

export function buildTrackFaces(layout: TrackLayout, mode: MeshColorMode): TrackFaces {
  // 布局可能来自损坏的缓存/props；非对象容器不能作为 WeakMap 键，
  // 也不能读取 pieces。返回稳定的空面集合，避免预览构建中断。
  if (!layout || typeof layout !== "object" || Array.isArray(layout)) return EMPTY_TRACK_FACES;
  let byMode = facesCache.get(layout);
  if (byMode) {
    const cached = byMode.get(mode);
    if (cached) return cached;
  } else {
    byMode = new Map();
    facesCache.set(layout, byMode);
  }

  const built = buildTrackFacesUncached(layout, mode);
  byMode.set(mode, built);
  return built;
}

/** 畸形布局的共享空面集合：无面、无标注、单位包围盒。 */
const EMPTY_TRACK_FACES: TrackFaces = {
  faces: [],
  labels: [],
  archUids: new Set<string>(),
  bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 },
};

function buildTrackFacesUncached(layout: TrackLayout, mode: MeshColorMode): TrackFaces {
  const faces: Face[] = [];
  const labels: FaceLabel[] = [];
  const archUids = new Set<string>();
  const bounds: FaceBounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, maxY: -Infinity };

  for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
    const piece = layout.pieces[pieceIndex]!;
    const def = piece.def;
    const samples = piece.samples;
    if (!def || !Array.isArray(samples?.centerline) || samples.centerline.length < 2 || !hasFinitePieceSamples(samples)) continue;
    const uid = piece.piece.uid;
    const tone = def.tone;
    // 特殊零件（彩虹换道器）带自己的分层车道面，不砌墙、不生成落到地面的底座（否则会把拱洞填实）；
    // 其余模块把整块路面按车道拆开并砌墙
    const custom = samples.surfaces !== undefined;
    if (custom) archUids.add(uid);
    const surfaces = samples.surfaces ?? splitLaneSurfaces(samples, layout.trackWidth);
    const surfaceCount = surfaces.length;
    const laneCount = surfaceCount;
    const laneWidthCm = layout.trackWidth / laneCount;
    const halfWidthCm = laneWidthCm / 2;
    // 墙厚换算成车道带内的横向比例；车道过窄时固定墙厚会超过车道净宽，
    // 除数为零会把墙顶点变成 Infinity/NaN。按车道净宽上限收紧墙厚，
    // 保证比例有限且有界（常规赛道取值不变）。
    const wallThicknessCm = Math.min(WALL_THICKNESS * 100, laneWidthCm * 0.2);
    const wallRatio = wallThicknessCm / Math.max(1e-6, laneWidthCm - wallThicknessCm);

    // 本模块相对入口的最高抬升（含横坡），决定渐变的终点
    let peakMm = 0;
    for (let surfaceIndex = 0; surfaceIndex < surfaceCount; surfaceIndex++) {
      const centerline = surfaces[surfaceIndex]!.centerline;
      const sampleCount = centerline.length;
      for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
        const sample = centerline[sampleIndex]!;
        peakMm = Math.max(peakMm, sample.z - piece.entry.z + Math.max(0, bankMmAt(sample)));
      }
    }

    const isBridge = def.height.kind === "hump" || def.height.kind === "wave" || def.height.kind === "profile";
    let pieceMaxY = -Infinity;

    for (let lane = 0; lane < surfaceCount; lane++) {
      const surface = surfaces[lane]!;
      const { centerline, left, right } = surface;
      // 右侧墙每条车道都有（外侧墙在车道 0 的右侧）；最左侧车道的左墙是赛道另一侧的外侧墙。
      const spans: WallSpan[] = [{ r0: -wallRatio, r1: 0, outer: lane === 0, outerSide: 0 }];
      if (lane === laneCount - 1) spans.push({ r0: 1, r1: 1 + wallRatio, outer: true, outerSide: 1 });

      const segmentCount = centerline.length - 1;
      const isLastLane = lane === laneCount - 1;
      const isPenultimateLane = lane === laneCount - 2;
      const paintLine = Math.min(0.06, 1.2 / laneWidthCm);
      for (let i = 0; i < segmentCount; i++) {
        const li = left[i]!;
        const ri = right[i]!;
        const lj = left[i + 1]!;
        const rj = right[i + 1]!;
        const heightMm = (centerline[i]!.z + centerline[i + 1]!.z) / 2 - piece.entry.z + Math.max(0, bankMmAt(centerline[i]!));
        const color = roadColor(def, tone, mode, heightMm, peakMm, lane, laneCount);
        const wallColor = mode === "family" ? WALL_GRAY : mixColor(color, WALL_GRAY, 0.55);

        // 路面
        const l0 = pointAt(li, ri, 1, halfWidthCm, 0, custom);
        const r0 = pointAt(li, ri, 0, halfWidthCm, 0, custom);
        const l1 = pointAt(lj, rj, 1, halfWidthCm, 0, custom);
        const r1 = pointAt(lj, rj, 0, halfWidthCm, 0, custom);
        pushFace(faces, "road", [l0, r0, r1, l1], color, uid);
        pieceMaxY = Math.max(pieceMaxY, l0[1], r0[1]);

        // 分层零件保留板厚和外缘，拱洞下方保持通透。
        const lowest = Math.min(l0[1], r0[1], l1[1], r1[1]);
        if (custom || lowest > ROAD_THICKNESS + 0.005) {
          pushFace(faces, "underside", [lower(l0, ROAD_THICKNESS), lower(r0, ROAD_THICKNESS), lower(r1, ROAD_THICKNESS), lower(l1, ROAD_THICKNESS)], UNDERSIDE_GRAY, uid);
        }
        if (custom) {
          const edgeColor = mixColor(color, BASE_GRAY, 0.45);
          if (lane === 0 || isLastLane) {
            pushFace(faces, "underside", [r0, lower(r0, ROAD_THICKNESS), lower(r1, ROAD_THICKNESS), r1], edgeColor, uid);
          }
          if (isPenultimateLane || isLastLane) {
            pushFace(faces, "underside", [l0, l1, lower(l1, ROAD_THICKNESS), lower(l0, ROAD_THICKNESS)], edgeColor, uid);
          }
          if (i === 0) pushFace(faces, "underside", [l0, lower(l0, ROAD_THICKNESS), lower(r0, ROAD_THICKNESS), r0], edgeColor, uid);
          if (i === segmentCount - 1) pushFace(faces, "underside", [r1, lower(r1, ROAD_THICKNESS), lower(l1, ROAD_THICKNESS), l1], edgeColor, uid);
        }

        // 墙与底座；分层零件（彩虹换道器）的拱面不砌墙，像参考图那样只画白色车道分隔线
        if (custom) {
          for (let edge = 0; edge < (lane === 0 ? 2 : 1); edge++) {
            const from = edge === 0 ? 1 - paintLine : 0;
            const to = edge === 0 ? 1 : paintLine;
            pushFace(
              faces,
              "paint",
              [
                pointAt(li, ri, to, halfWidthCm, PAINT_LIFT, true),
                pointAt(li, ri, from, halfWidthCm, PAINT_LIFT, true),
                pointAt(lj, rj, from, halfWidthCm, PAINT_LIFT, true),
                pointAt(lj, rj, to, halfWidthCm, PAINT_LIFT, true),
              ],
              RAIL_WHITE,
              uid,
            );
          }
        } else {
          for (let spanIndex = 0; spanIndex < spans.length; spanIndex++) {
            addWall(faces, spans[spanIndex]!, li, ri, lj, rj, halfWidthCm, wallColor, uid);
          }
        }

        // 起点模块入口处的起跑线
        if (isStartPiece(def.id) && i === 0) {
          pushFace(
            faces,
            "paint",
            [
              pointAt(li, ri, 1, halfWidthCm, PAINT_LIFT),
              pointAt(li, ri, 0, halfWidthCm, PAINT_LIFT),
              pointAt(lj, rj, 0, halfWidthCm, PAINT_LIFT),
              pointAt(lj, rj, 1, halfWidthCm, PAINT_LIFT),
            ],
            START_LINE,
            uid,
          );
        }
      }
    }

    // 桥形模块（拱、起伏、龙背）在两侧外侧边缘的中点各立一根支柱，从地面撑到桥面
    if (isBridge) {
      const whole = samples;
      const mid = Math.floor((whole.centerline.length - 1) / 2);
      const centerSample = whole.centerline[mid];
      const leftSample = whole.left?.[mid];
      const rightSample = whole.right?.[mid];
      // 导入/损坏的桥形模块可能缺少边缘采样；没有可靠的中点边缘就不立支柱，
      // 避免越界读取让整条赛道的几何构建抛错。
      if (centerSample && leftSample && rightSample) {
        const wholeHalfWidthCm = layout.trackWidth / 2;
        const leftEdge = pointAt(leftSample, rightSample, 1, wholeHalfWidthCm, 0);
        const rightEdge = pointAt(leftSample, rightSample, 0, wholeHalfWidthCm, 0);
        const heading = (centerSample.heading * Math.PI) / 180;
        bridgeEdgesScratch[0] = leftEdge;
        bridgeEdgesScratch[1] = rightEdge;
        for (let edgeIndex = 0; edgeIndex < bridgeEdgesScratch.length; edgeIndex++) {
          const edge = bridgeEdgesScratch[edgeIndex]!;
          if (edge[1] > ROAD_THICKNESS + 0.05) addPillar(faces, edge, heading, uid);
        }
      }
    }

    if (def.challenge && Number.isFinite(pieceMaxY)) {
      const middle = samples.centerline[Math.floor(samples.centerline.length / 2)];
      if (middle) {
        labels.push({ pieceUid: uid, text: def.name, anchor: [middle.x / 100, pieceMaxY + WALL_HEIGHT + 0.06, -middle.y / 100] });
      }
    }
  }

  let boundsMinX = bounds.minX;
  let boundsMaxX = bounds.maxX;
  let boundsMinZ = bounds.minZ;
  let boundsMaxZ = bounds.maxZ;
  let boundsMaxY = bounds.maxY;
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const points = faces[faceIndex]!.points;
    for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
      const p = points[pointIndex]!;
      if (p[0] < boundsMinX) boundsMinX = p[0];
      if (p[0] > boundsMaxX) boundsMaxX = p[0];
      if (p[2] < boundsMinZ) boundsMinZ = p[2];
      if (p[2] > boundsMaxZ) boundsMaxZ = p[2];
      if (p[1] > boundsMaxY) boundsMaxY = p[1];
    }
  }
  bounds.minX = boundsMinX;
  bounds.maxX = boundsMaxX;
  bounds.minZ = boundsMinZ;
  bounds.maxZ = boundsMaxZ;
  bounds.maxY = boundsMaxY;
  if (!Number.isFinite(bounds.minX)) Object.assign(bounds, { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 });

  return { faces, labels, archUids, bounds };
}

// ---------- 面 → three.js 网格 ----------

/** three.js 顶点色按线性空间解释，把 #rrggbb 转成线性 0～1 通道 */
function srgbToLinear(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}
export function colorChannels(hex: string): RGB {
  const cached = LINEAR_COLOR_CACHE.get(hex);
  if (cached) return cached;
  const [r, g, b] = cachedRgb(hex);
  const rgb: RGB = [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
  LINEAR_COLOR_CACHE.set(hex, rgb);
  return rgb;
}

/** Average two finite values without overflowing when their sum exceeds Number.MAX_VALUE. */
export function finiteMidpoint(min: number, max: number): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : 0;
  return safeMin / 2 + safeMax / 2;
}

/** 线性颜色缓存：`buildTrackMesh` 逐面调用，颜色集合很小，缓存后省去重复幂运算。 */
const LINEAR_COLOR_CACHE = new Map<string, RGB>();

class MeshBuilder {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  get empty(): boolean {
    return this.indices.length === 0;
  }

  /**
   * 追加一个四边形：a、b、c、d 按循环顺序给出（a→b→c→d 绕一圈）。
   * 两个三角形必须同向剖分 (a,b,c) + (a,c,d)，否则法线一正一反，
   * 带阴影时会出现一半发黑的三角齿。
   */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: RGB): void {
    const base = this.positions.length / 3;
    this.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    this.colors.push(color[0], color[1], color[2], color[0], color[1], color[2], color[0], color[1], color[2], color[0], color[1], color[2]);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** 直接从 face.points 写入，省去逐面解构出的四个临时变量。 */
  quadPoints(points: readonly [Vec3, Vec3, Vec3, Vec3], color: RGB): void {
    this.quad(points[0], points[1], points[2], points[3], color);
  }

  build(): MeshBuffers {
    return {
      positions: new Float32Array(this.positions),
      colors: new Float32Array(this.colors),
      indices: new Uint32Array(this.indices),
    };
  }
}

/**
 * 网格构建缓存：选中变化会重建上万个面的缓冲（约 15ms），但 faces 不变时结果只取决于 uid。
 * 每份 faces 最多缓存 8 个 uid（含 null），足够覆盖反复选中/取消选中的常见路径。
 */
const meshCache = new WeakMap<TrackFaces, Map<string, TrackMesh>>();
const MESH_CACHE_LIMIT = 8;
const keyBuffer: string[] = [];

/** 把面列表按类型合并成几组网格；选中模块的路面与标线单独一组 */
export function buildTrackMesh(faces: TrackFaces, selectedUid?: string | null, selectedUids?: readonly string[]): TrackMesh {
  // 面集合可能来自损坏的缓存/props；非对象容器不能作为 WeakMap 键。
  // 返回稳定的空网格，避免 3D 预览在构建缓存时抛错中断。
  if (!faces || typeof faces !== "object" || Array.isArray(faces)) return EMPTY_TRACK_MESH;
  // 多选列表可能来自损坏的 props；非字符串项读 length 会抛错并中断整个预览缓存。
  const validUids = Array.isArray(selectedUids) ? selectedUids.filter((uid): uid is string => typeof uid === "string") : [];
  const extra = validUids.length ? new Set(validUids) : null;
  // 空字符串是合法的 piece uid；只有 null/undefined 才表示「未选中」。
  // 用同一个 key 会让先缓存的空选区被空 uid 的选中复用，丢失高亮。
  const head = selectedUid == null ? "-" : `${selectedUid.length}:${selectedUid}`;
  let key = `${head}|`;
  if (extra) {
    keyBuffer.length = 0;
    for (const uid of extra) keyBuffer.push(uid);
    keyBuffer.sort();
    for (let index = 0; index < keyBuffer.length; index++) {
      if (index) key += ",";
      const uid = keyBuffer[index]!;
      key += `${uid.length}:${uid}`;
    }
  }
  let byUid = meshCache.get(faces);
  if (byUid) {
    const cached = byUid.get(key);
    if (cached) return cached;
  } else {
    byUid = new Map();
    meshCache.set(faces, byUid);
  }
  const built = buildTrackMeshUncached(faces, selectedUid, extra);
  if (byUid.size >= MESH_CACHE_LIMIT) {
    // 淘汰最早插入的一项（Map 保持插入顺序）
    const oldest = byUid.keys().next().value;
    if (oldest !== undefined) byUid.delete(oldest);
  }
  byUid.set(key, built);
  return built;
}

/** 畸形面集合的共享空网格：四个缓冲均为空，无选中高亮。 */
const EMPTY_TRACK_MESH: TrackMesh = {
  road: { positions: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0) },
  selected: null,
  walls: { positions: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0) },
  rails: { positions: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0) },
  paint: { positions: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0) },
};

function buildTrackMeshUncached(faces: TrackFaces, selectedUid?: string | null, selectedUids?: ReadonlySet<string> | null): TrackMesh {
  const road = new MeshBuilder();
  const selected = new MeshBuilder();
  const walls = new MeshBuilder();
  const rails = new MeshBuilder();
  const paint = new MeshBuilder();

  let extraSelected: Set<string> | undefined = selectedUids instanceof Set ? selectedUids : selectedUids ? new Set(selectedUids) : undefined;
  if (selectedUid != null) {
    if (extraSelected) extraSelected.add(selectedUid);
    else extraSelected = new Set<string>().add(selectedUid);
  }
  const selectedSet = extraSelected;
  const sourceFaces = Array.isArray(faces.faces) ? faces.faces : [];
  for (let faceIndex = 0; faceIndex < sourceFaces.length; faceIndex++) {
    const face = sourceFaces[faceIndex]!;
    if (!face || typeof face !== "object" || typeof face.color !== "string") continue;
    const points = face.points;
    if (!Array.isArray(points) || points.length < 4) continue;
    let finitePoints = true;
    for (let pointIndex = 0; pointIndex < 4; pointIndex++) {
      const point = points[pointIndex]!;
      if (!point || !isFloat32Coordinate(point[0]) || !isFloat32Coordinate(point[1]) || !isFloat32Coordinate(point[2])) {
        finitePoints = false;
        break;
      }
    }
    if (!finitePoints) continue;
    const isSelected = selectedSet?.has(face.pieceUid) ?? false;
    // Palette preservation is per piece: mixing an arch with a normal piece
    // must not apply the arch's gentle tint to the normal piece's highlight.
    const preservePalette = isSelected && faces.archUids instanceof Set && faces.archUids.has(face.pieceUid);
    const color = colorChannels(preservePalette && face.type === "road" ? mixColor(face.color, "#38bdf8", 0.08) : face.color);
    switch (face.type) {
      case "road":
      case "base":
      case "underside":
      case "pillar":
        (isSelected && face.type === "road" ? selected : road).quadPoints(points as [Vec3, Vec3, Vec3, Vec3], color);
        break;
      case "wall":
        walls.quadPoints(points as [Vec3, Vec3, Vec3, Vec3], color);
        break;
      case "rail":
        rails.quadPoints(points as [Vec3, Vec3, Vec3, Vec3], color);
        break;
      case "paint":
        (isSelected ? selected : paint).quadPoints(points as [Vec3, Vec3, Vec3, Vec3], color);
        break;
    }
  }

  return {
    road: road.build(),
    selected: selected.empty ? null : selected.build(),
    walls: walls.build(),
    rails: rails.build(),
    paint: paint.build(),
  };
}
