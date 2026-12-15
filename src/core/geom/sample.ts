import type { HeightSpec, PathSpec, PieceDef, RollSpec } from "../model/types";
import { KUNLUN_PIECES } from "../catalog/kunlun-map";
import { MUSASABI, MUSASABI_EDGES, MUSASABI_LAUNCH_PX } from "../catalog/musasabi-spec";
import { degToRad, radToDeg, rotate } from "./math";

const TAU = 2 * Math.PI;
const HALF_PI = Math.PI / 2;

/**
 * 几何采样：把一个模块的平面路径、高度剖面和横坡展开成一组等间距的点。
 * 2D 渲染、3D 渲染和校验规则都使用这里的输出，保证三个视图一致。
 *
 * 单位：平面坐标厘米，高度毫米，角度度。
 * 世界坐标 y 轴向上，逆时针为正；画布渲染时再翻转到屏幕坐标。
 */

/** 位姿：某个端口（入口或出口）的位置、朝向、高度和当前翻滚角 */
export interface Pose {
  x: number;
  y: number;
  /** 朝向（度），0 表示朝 +x 方向 */
  heading: number;
  /** 路面高度（毫米），0 为地面 */
  z: number;
  /** 路面当前翻滚角（度），0 为水平 */
  roll: number;
}

/** 沿模块中心线或边缘的一个采样点 */
export interface Sample {
  x: number;
  y: number;
  z: number;
  roll: number;
  /** 该点处路径的切线方向（度，世界坐标） */
  heading: number;
  /** 沿模块长度方向的位置比例 0～1 */
  t: number;
  /** 车道中心相对赛道中心的横向偏移（厘米），横坡换算用 */
  lateralOffsetCm?: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * 单独的一条车道面。路面本身是一整块，但 3D 渲染时每条车道是一条独立的带：
 * 车道之间有矮墙分隔，横坡、坡道也让每条车道的高度各不相同。
 */
export interface LaneSurface {
  lane: number;
  centerline: Sample[];
  left: Sample[];
  right: Sample[];
  outline: Point[];
}

export interface PieceSamples {
  entry: Pose;
  exit: Pose;
  /** 中心线 */
  centerline: Sample[];
  /** 左边缘（行进方向左侧，含赛道半宽） */
  left: Sample[];
  /** 右边缘 */
  right: Sample[];
  /** 模块占地轮廓（左边缘正向 + 右边缘反向），用于绘制和重叠检测 */
  outline: Point[];
  /** 特殊零件按车道单独生成的车道面；存在时 3D 渲染优先使用 */
  surfaces?: LaneSurface[];
}

/** 昆仑四驱赛道数据库给出的彩虹换道器最高路面（毫米）。 */
export const RAINBOW_RISE = KUNLUN_PIECES["rainbow-changer"]!.peak;

const RAINBOW_TRACE_COUNT = 60;
const rainbowTraceSin: number[] = new Array(RAINBOW_TRACE_COUNT + 1);
const rainbowTraceCos: number[] = new Array(RAINBOW_TRACE_COUNT + 1);
const rainbowTraceInvSin6: number[] = new Array(RAINBOW_TRACE_COUNT + 1);
const rainbowTraceInvSin10: number[] = new Array(RAINBOW_TRACE_COUNT + 1);
for (let i = 0; i <= RAINBOW_TRACE_COUNT; i++) {
  const angle = Math.PI * (i / RAINBOW_TRACE_COUNT);
  const sine = i === 0 || i === RAINBOW_TRACE_COUNT ? 0 : Math.sin(angle);
  const invSin = 1 - sine;
  rainbowTraceSin[i] = sine;
  rainbowTraceCos[i] = Math.cos(angle);
  rainbowTraceInvSin6[i] = invSin ** 6;
  rainbowTraceInvSin10[i] = invSin ** 10;
}
/** 拱面在两端保留向前的水平切线，并在跨越方向形成连续圆拱。 */
function sampleRainbowSurfaces(entry: Pose, flip: boolean, trackWidth: number, radius: number): LaneSurface[] {
  const laneWidth = trackWidth / 5;
  const sign = flip ? -1 : 1;
  const count = RAINBOW_TRACE_COUNT;
  const headingRad = degToRad(entry.heading);
  const headingCos = Math.cos(headingRad);
  const headingSin = Math.sin(headingRad);
  const trace = (entryOffset: number, exitOffset: number, elevated: boolean): Sample[] => {
    const start = entryOffset;
    const end = 2 * radius * sign - exitOffset;
    const spanCenter = (start + end) / 2;
    const spanRadius = (end - start) / 2;
    const distanceFromArchCenter = entryOffset + laneWidth / 2;
    const archHeight = RAINBOW_RISE + (entryOffset - laneWidth / 2) * 4;
    const result: Sample[] = new Array(count + 1);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const sine = rainbowTraceSin[i]!;
      // 短拱脚沿端口方向接地，随后让主拱尽量在竖直平面内升起。
      const depth = elevated
        ? (radius * (0.05 + 0.38 * rainbowTraceInvSin6[i]!) + distanceFromArchCenter * 0.2) * sine
        : (laneWidth / 2 + (radius - laneWidth) * (1 - sine) ** 2 + (entryOffset - 2 * laneWidth) * sign) * sine;
      const span = spanCenter - spanRadius * rainbowTraceCos[i]!;
      const x = depth * headingCos - span * headingSin;
      const y = depth * headingSin + span * headingCos;
      const rise = elevated ? archHeight * sine * (1 - rainbowTraceInvSin10[i]!) : 0;
      result[i] = {
        x: entry.x + x,
        y: entry.y + y,
        z: entry.z + rise,
        roll: entry.roll,
        heading: entry.heading + 180 * t * sign,
        t,
        lateralOffsetCm: entryOffset + (exitOffset - entryOffset) * t,
      };
    }
    return result;
  };

  // 从各端口的行进方向看，车道由右往左编号。1～4 顺移一轨，5 贴地回到 1。
  const upperEdges: Sample[][] = new Array(5);
  for (let edge = 0; edge < 5; edge++) upperEdges[edge] = trace((edge - 2.5) * laneWidth, (edge - 1.5) * laneWidth, true);
  const groundEdges = [trace(1.5 * laneWidth, -2.5 * laneWidth, false), trace(2.5 * laneWidth, -1.5 * laneWidth, false)];
  const surfaces: LaneSurface[] = new Array(5);
  for (let lane = 0; lane < 5; lane++) {
    const edges = lane < 4 ? upperEdges : groundEdges;
    const edge = lane < 4 ? lane : 0;
    const right = edges[edge]!;
    const left = edges[edge + 1]!;
    const centerline = lane < 4
      ? trace((lane - 2) * laneWidth, (lane - 1) * laneWidth, true)
      : trace(2 * laneWidth, -2 * laneWidth, false);
    const outline: Sample[] = new Array(left.length + right.length);
    for (let i = 0; i < left.length; i++) outline[i] = left[i]!;
    for (let i = 0; i < right.length; i++) outline[left.length + right.length - 1 - i] = right[i]!;
    surfaces[lane] = { lane, centerline, left, right, outline };
  }
  return surfaces;
}

/**
 * 飞鼠换道器：五条贴地普通车道 + 两条独立坡道（起跳 / 落地），中间留断口。
 * 坡道轮廓顶点来自官方俯视图逐像素扫描的 MUSASABI_EDGES，与江门视图同源，
 * 不会把整块五轨一起抬成连续拱桥。
 */
function sampleMusasabiSurfaces(
  entry: Pose,
  flat: PieceSamples,
  trackWidth: number,
  flip: boolean,
): LaneSurface[] {
  const flatGround: PieceSamples = {
    ...flat,
    centerline: flat.centerline.map((sample) => ({ ...sample, z: entry.z })),
    left: flat.left.map((sample) => ({ ...sample, z: entry.z })),
    right: flat.right.map((sample) => ({ ...sample, z: entry.z })),
  };
  const flatSurfaces = splitLaneSurfaces(flatGround, trackWidth, 5, 0);

  const flipSign = flip ? -1 : 1;
  const lengthCm = MUSASABI.lengthMm / 10;
  const halfWidthCm = trackWidth / 2;
  const toX = (px: number) => (px / MUSASABI.imageSpan) * lengthCm;
  const toY = (py: number) =>
    -halfWidthCm + ((py - MUSASABI.imageTop) / (MUSASABI.imageBottom - MUSASABI.imageTop)) * trackWidth;
  const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
  const edgeY = (edge: readonly (readonly [number, number])[], px: number): number => {
    if (px <= edge[0]![0]) return edge[0]![1];
    for (let index = 1; index < edge.length; index++) {
      const previous = edge[index - 1]!;
      const current = edge[index]!;
      if (px <= current[0]) {
        return previous[1] + ((px - previous[0]) / (current[0] - previous[0])) * (current[1] - previous[1]);
      }
    }
    return edge[edge.length - 1]![1];
  };
  const rampBand = (
    topEdge: readonly (readonly [number, number])[],
    bottomEdge: readonly (readonly [number, number])[],
    pxStart: number,
    pxEnd: number,
    fromZ: number,
    toZ: number,
    lane: number,
  ): LaneSurface => {
    const samples = [pxStart, pxEnd];
    for (let index = 0; index <= 96; index++) {
      const px = (index / 96) * MUSASABI.imageSpan;
      if (px > pxStart && px < pxEnd) samples.push(px);
    }
    samples.sort((a, b) => a - b);
    const left: Sample[] = [];
    const right: Sample[] = [];
    const centerline: Sample[] = [];
    for (const px of samples) {
      const u = clamp01((px - pxStart) / (pxEnd - pxStart));
      const z = entry.z + fromZ + (toZ - fromZ) * u;
      const x = toX(px);
      const topY = toY(edgeY(topEdge, px));
      const bottomY = toY(edgeY(bottomEdge, px));
      const sampleAt = (localY: number): Sample => {
        const [worldX, worldY] = rotate(x, localY * flipSign, entry.heading);
        return {
          x: entry.x + worldX,
          y: entry.y + worldY,
          z,
          roll: entry.roll,
          heading: entry.heading,
          t: clamp01(px / MUSASABI.imageSpan),
          lateralOffsetCm: localY * flipSign,
        };
      };
      left.push(sampleAt(topY));
      right.push(sampleAt(bottomY));
      centerline.push(sampleAt((topY + bottomY) / 2));
    }
    return { lane, centerline, left, right, outline: [...left, ...right.slice().reverse()] };
  };

  return [
    ...flatSurfaces,
    rampBand(
      MUSASABI_EDGES.launchTop, MUSASABI_EDGES.launchBottom,
      MUSASABI_LAUNCH_PX.start, MUSASABI_LAUNCH_PX.end, 0, MUSASABI.peakMm, 5,
    ),
    rampBand(
      MUSASABI_EDGES.landTop, MUSASABI_EDGES.landBottom,
      MUSASABI.landStartPx, MUSASABI.landEndPx, MUSASABI.peakMm, 0, 6,
    ),
  ];
}

/** 赛道起点的位姿 */
export function originPose(): Pose {
  return { x: 0, y: 0, heading: 0, z: 0, roll: 0 };
}

interface LocalPoint {
  x: number;
  y: number;
  angleRad: number;
  /** 切线方向（度） */
  angle: number;
}

/** 平面路径在比例 t 处的局部坐标。未镜像时 arc 向左弯，s 向 shift 的方向横移 */
export function pathPoint(path: PathSpec, t: number): LocalPoint {
  const out: LocalPoint = { x: 0, y: 0, angle: 0, angleRad: 0 };
  writePathPoint(path, t, out);
  return out;
}

/** 写入调用方提供的对象，供逐采样点循环复用，避免每点分配一个局部坐标对象。 */
function writePathPoint(path: PathSpec, t: number, out: LocalPoint): void {
  switch (path.kind) {
    case "line":
      out.x = path.length * t;
      out.y = 0;
      out.angle = 0;
      out.angleRad = 0;
      return;
    case "arc": {
      const a = degToRad(path.angle * t);
      out.x = path.radius * Math.sin(a);
      out.y = path.radius * (1 - Math.cos(a));
      out.angle = path.angle * t;
      out.angleRad = a;
      return;
    }
    case "s": {
      // 三次平滑过渡：起点和终点的切线都沿行进方向
      const y = path.shift * t * t * (3 - 2 * t);
      const dy = path.shift * 6 * t * (1 - t);
      const angleRad = Math.atan2(dy, path.length);
      out.x = path.length * t;
      out.y = y;
      out.angle = radToDeg(angleRad);
      out.angleRad = angleRad;
      return;
    }
    case "bezier": {
      const { p1, p2, p3 } = bezierControls(path);
      const u = 1 - t;
      const x = 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x;
      const y = 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y;
      const dx = 3 * u * u * p1.x + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
      const dy = 3 * u * u * p1.y + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
      const angleRad = Math.atan2(dy, dx);
      out.x = x;
      out.y = y;
      out.angle = radToDeg(angleRad);
      out.angleRad = angleRad;
      return;
    }
  }
}

/**
 * 由昆仑端口位移生成三次贝塞尔控制点。
 * 起点切线沿 +x，终点切线为 turn；控制柄长度取同角度圆弧的三次近似，
 * 这样普通圆弧仍接近标准圆，而横坡弯道等不规则端口也能精确落在 `out` 上。
 */
type BezierPath = Extract<PathSpec, { kind: "bezier" }>;
interface BezierControls {
  p1: Point;
  p2: Point;
  p3: Point;
}
const bezierControlsCache = new WeakMap<BezierPath, BezierControls>();

function bezierControls(path: BezierPath): BezierControls {
  const cached = bezierControlsCache.get(path);
  if (cached) return cached;
  const p3 = path.out;
  const turn = path.turn;
  const chord = Math.hypot(p3.x, p3.y);
  const a = degToRad(turn);
  const radians = Math.abs(a);
  const radius = radians < 1e-9 ? chord : chord / (2 * Math.sin(radians / 2));
  const handle = (4 / 3) * Math.tan(radians / 4) * radius;
  const controls = {
    p1: { x: handle, y: 0 },
    p2: { x: p3.x - handle * Math.cos(a), y: p3.y - handle * Math.sin(a) },
    p3,
  };
  bezierControlsCache.set(path, controls);
  return controls;
}

/** 路径出口相对入口的转角（度，未镜像） */
export function pathTurn(path: PathSpec): number {
  if (path.kind === "arc") return path.angle;
  if (path.kind === "bezier") return path.turn;
  return 0;
}

/** 高度剖面在比例 t 处的相对高度（毫米） */
export function heightAt(height: HeightSpec, t: number, entryZ: number): number {
  switch (height.kind) {
    case "flat":
      return 0;
    case "slope":
      return height.rise * t;
    case "hump":
      return height.height * Math.sin(Math.PI * height.peaks * t) ** 2;
    case "wave":
      return height.amplitude * Math.sin(TAU * height.cycles * t);
    case "drop":
      // 落差发生在模块末端；height 为 0 时表示直接落到地面
      if (t < 1) return 0;
      return -(height.height > 0 ? height.height : entryZ);
    case "profile": {
      const n = height.samples.length;
      if (n < 2) return 0;
      const p = t * (n - 1);
      const i = Math.min(Math.floor(p), n - 2);
      const lower = height.samples[i]!;
      return lower + (height.samples[i + 1]! - lower) * (p - i);
    }
  }
}

/**
 * 反向连接时的相对高度：从本地出口进入、入口离开，高度剖面沿行进方向倒放。
 * 昆仑用同一块坡道模块的正接/反接表示上坡/下坡，这里保持同样的语义。
 */
export function reverseHeightAt(height: HeightSpec, t: number, entryZ: number): number {
  if (height.kind === "drop" && height.height === 0) return 0;
  return heightAt(height, 1 - t, entryZ) - heightAt(height, 1, entryZ);
}

/** 横坡角在比例 t 处的值（度）；reverse 表示从出口向入口采样 */
export function rollAt(roll: RollSpec | undefined, t: number, reverse = false): number {
  if (roll === undefined) return 0;
  const u = reverse ? 1 - t : t;
  return typeof roll === "number" ? roll : roll.from + (roll.to - roll.from) * u;
}

/** 渐变横坡在出口处累计的翻滚角；固定横坡不累计 */
export function rollDelta(roll: RollSpec | undefined, reverse = false): number {
  if (!roll || typeof roll === "number") return 0;
  return reverse ? roll.from - roll.to : roll.to - roll.from;
}

/** 模块出口相对入口的高度变化（毫米） */
export function heightDelta(height: HeightSpec, entryZ: number, reverse = false): number {
  if (reverse && height.kind === "drop" && height.height === 0) return 0;
  return reverse ? -heightAt(height, 1, entryZ) : heightAt(height, 1, entryZ);
}

/**
 * 已知出口高度时反推入口高度，用于模块反向接到另一个模块上的情况。
 * 落到地面的断崖出口恒为 0，无法反推，按地面处理。
 */
export function entryZFromExit(height: HeightSpec, exitZ: number, reverse = false): number {
  if (height.kind === "drop" && height.height === 0) return 0;
  const delta = heightAt(height, 1, 0);
  return reverse ? exitZ + delta : exitZ - delta;
}

/** 采样点数量：约每 5 厘米一个，限制在 8～60 个 */
export function sampleCount(length: number): number {
  if (!Number.isFinite(length) || length <= 0) return 8;
  return Math.min(60, Math.max(8, Math.ceil(length / 5)));
}

/** 把模块的局部路径推进到底，返回出口位姿 */
// writePathPoint 同步写入、无重入；advance 每帧调用，复用同一个终点对象省去逐次分配。
const advanceEnd: LocalPoint = { x: 0, y: 0, angle: 0, angleRad: 0 };
export function advance(entry: Pose, def: PieceDef, flip: boolean, reverse = false): Pose {
  writePathPoint(def.path, 1, advanceEnd);
  const end = advanceEnd;
  const sign = flip ? -1 : 1;
  const headingRad = degToRad(entry.heading);
  const cosine = Math.cos(headingRad);
  const sine = Math.sin(headingRad);
  const localY = end.y * sign;
  const dx = end.x * cosine - localY * sine;
  const dy = end.x * sine + localY * cosine;
  return {
    x: entry.x + dx,
    y: entry.y + dy,
    heading: entry.heading + pathTurn(def.path) * sign,
    z: entry.z + heightDelta(def.height, entry.z, reverse),
    roll: entry.roll + rollDelta(def.roll, reverse) * sign,
  };
}

/** 采样一个模块：中心线、左右边缘和占地轮廓 */
export function samplePiece(def: PieceDef, entry: Pose, flip: boolean, trackWidth: number, reverse = false): PieceSamples {
  const sign = flip ? -1 : 1;
  const half = trackWidth / 2;
  const count = sampleCount(def.length);
  const headingRad = degToRad(entry.heading);
  const headingCos = Math.cos(headingRad);
  const headingSin = Math.sin(headingRad);
  const capacity = count + 1;
  const centerline: Sample[] = new Array(capacity);
  const left: Sample[] = new Array(capacity);
  const right: Sample[] = new Array(capacity);
  const point: LocalPoint = { x: 0, y: 0, angle: 0, angleRad: 0 };
  // 反接高度 = heightAt(1-t) - heightAt(1)，后者与 t 无关，循环外算一次即可。
  const reverseEndHeight = reverse ? heightAt(def.height, 1, entry.z) : 0;
  // 反接到地面断崖时高度恒为 0；判据与 t 无关，循环外解析一次。
  const reverseDropToGround = reverse && def.height.kind === "drop" && def.height.height === 0;
  // 固定横坡与 t 无关，循环外解析一次；只有渐变横坡才逐点插值。
  const fixedRoll = typeof def.roll === "number" ? def.roll : null;

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    writePathPoint(def.path, t, point);
    const p = point;
    const ly = p.y * sign;
    const wx = p.x * headingCos - ly * headingSin;
    const wy = p.x * headingSin + ly * headingCos;
    const normalRad = p.angleRad + HALF_PI;
    const normalCos = Math.cos(normalRad);
    const normalSin = Math.sin(normalRad);
    const z = entry.z + (reverse
      ? (reverseDropToGround ? 0 : heightAt(def.height, 1 - t, entry.z) - reverseEndHeight)
      : heightAt(def.height, t, entry.z));
    const roll = entry.roll + (fixedRoll !== null ? fixedRoll : rollAt(def.roll, t, reverse)) * sign;
    const heading = entry.heading + p.angle * sign;
    centerline[i] = { x: entry.x + wx, y: entry.y + wy, z, roll, heading, t };
    left[i] = edgePoint(p, normalCos, normalSin, half, entry, sign, z, roll, heading, t, headingCos, headingSin);
    right[i] = edgePoint(p, normalCos, normalSin, -half, entry, sign, z, roll, heading, t, headingCos, headingSin);
  }

  const surfaces = def.special === "rainbow" && def.path.kind === "arc"
    ? sampleRainbowSurfaces(entry, flip, trackWidth, def.path.radius)
    : def.special === "musasabi"
      ? sampleMusasabiSurfaces(entry, {
          entry,
          exit: advance(entry, def, flip, reverse),
          centerline,
          left,
          right,
          outline: [...left.map(toPoint), ...right.map(toPoint).reverse()],
        }, trackWidth, flip)
      : undefined;

  // 轮廓按「左边缘正序 + 右边缘逆序」闭合。一次分配、从尾部倒填右边缘，
  // 避免 right.map().reverse() 产生两个中间数组。
  const outline: Point[] = new Array(count * 2 + 2);
  for (let i = 0; i <= count; i++) outline[i] = toPoint(left[i]!);
  for (let i = 0; i <= count; i++) outline[count * 2 + 1 - i] = toPoint(right[i]!);

  return {
    entry,
    exit: advance(entry, def, flip, reverse),
    centerline,
    left,
    right,
    outline,
    surfaces,
  };
}

function edgePoint(
  p: LocalPoint,
  normalCos: number,
  normalSin: number,
  offset: number,
  entry: Pose,
  sign: number,
  z: number,
  roll: number,
  heading: number,
  t: number,
  headingCos: number,
  headingSin: number,
): Sample {
  // 先在未镜像的局部坐标里沿法线偏移，再整体镜像并旋转到世界坐标；
  // 镜像后「左边缘」落到赛道的另一侧，与弯道方向一致
  const lx = p.x + offset * normalCos;
  const ly = p.y + offset * normalSin;
  const signedLy = ly * sign;
  const wx = lx * headingCos - signedLy * headingSin;
  const wy = lx * headingSin + signedLy * headingCos;
  return { x: entry.x + wx, y: entry.y + wy, z, roll, heading, t };
}

function toPoint(s: Sample): Point {
  return { x: s.x, y: s.y };
}

/** 五条车道之间的视觉间隙（厘米）。真实赛道车道紧贴，这里留出细缝让分层和相邻车道一眼可辨。 */
export const LANE_GAP_CM = 0.5;

function lerpSample(right: Sample, left: Sample, ratio: number, lateralOffsetCm: number): Sample {
  const roll = right.roll + (left.roll - right.roll) * ratio;
  return {
    x: right.x + (left.x - right.x) * ratio,
    y: right.y + (left.y - right.y) * ratio,
    z: right.z + (left.z - right.z) * ratio,
    roll,
    heading: right.heading + (left.heading - right.heading) * ratio,
    t: right.t + (left.t - right.t) * ratio,
    // 记录车道中心在整块赛道里的横向位置，横坡高差由渲染器按真实比例换算
    lateralOffsetCm,
  };
}

/**
 * 把一整块五轨路面拆成五条带间隙的独立车道面（gapCm 为 0 时车道紧贴，由白色分隔线区分）。
 * 车道之间留出细缝，参考图里相邻赛道与上下层的分隔才能看清。
 */
export function splitLaneSurfaces(
  samples: PieceSamples,
  trackWidth: number,
  laneCount = 5,
  gapCm = LANE_GAP_CM,
): LaneSurface[] {
  const laneWidth = trackWidth / laneCount;
  const gap = Math.min(gapCm, laneWidth * 0.2);
  const surfaces: LaneSurface[] = [];
  const capacity = samples.centerline.length;
  for (let lane = 0; lane < laneCount; lane++) {
    const lo = (lane * laneWidth + gap / 2) / trackWidth;
    const hi = ((lane + 1) * laneWidth - gap / 2) / trackWidth;
    const centerRatio = (lo + hi) / 2;
    const lateralOffsetCm = (centerRatio * 2 - 1) * (trackWidth / 2);
    const centerline: Sample[] = new Array(capacity);
    const left: Sample[] = new Array(capacity);
    const right: Sample[] = new Array(capacity);
    for (let i = 0; i < samples.centerline.length; i++) {
      const r = samples.right[i]!;
      const l = samples.left[i]!;
      centerline[i] = lerpSample(r, l, centerRatio, lateralOffsetCm);
      right[i] = lerpSample(r, l, lo, lateralOffsetCm);
      left[i] = lerpSample(r, l, hi, lateralOffsetCm);
    }
    // 注意不能原地 reverse：right 本身要保持「沿行进方向」的点序，供 3D 逐截面取点。
    // 轮廓单独预分配并从尾部倒填右边缘，避免 reverse 产生中间数组。
    const outline: Sample[] = new Array(left.length + right.length);
    for (let i = 0; i < left.length; i++) outline[i] = left[i]!;
    for (let i = 0; i < right.length; i++) outline[left.length + right.length - 1 - i] = right[i]!;
    surfaces.push({ lane, centerline, left, right, outline });
  }
  return surfaces;
}
