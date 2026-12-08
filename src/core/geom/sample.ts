import type { HeightSpec, PathSpec, PieceDef, RollSpec } from "../model/types";
import { degToRad, radToDeg, rotate } from "./math";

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

/**
 * 彩虹换道器拱顶高度（毫米）。昆仑四驱赛道数据库里这件零件的最高路面约 900 mm，
 * 我们按参考图的拱高与拱宽比例取 500 mm，待实物校准。
 */
export const RAINBOW_RISE = 500;
/** 拱腿占据掉头路径的比例：从 LEG_START 到 LEG_END 平滑翘到拱顶，中间一段是平缓的拱顶 */
const RAINBOW_LEG_START = 0.02;
const RAINBOW_LEG_END = 0.38;
/** 穹面横截面是圆弧：最外侧车道在拱顶处的倾斜角（度），圆弧半径由车道组半宽反推 */
const RAINBOW_DOME_EDGE_DEG = 35;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** 五次平滑过渡：两端的速度和加速度都为 0，拱脚贴地、拱肩圆润 */
function smootherstep(value: number): number {
  const x = clamp01(value);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** 拱形高度剖面（0～1）：两条拱腿各用一段 S 形曲线平滑翘起，拱顶一段保持最高 */
export function rainbowArch(t: number): number {
  const legLength = RAINBOW_LEG_END - RAINBOW_LEG_START;
  const up = smootherstep((t - RAINBOW_LEG_START) / legLength);
  const down = smootherstep((1 - t - RAINBOW_LEG_START) / legLength);
  return up * down;
}

/**
 * 彩虹换道器的车道面（对标昆仑四驱的彩虹换道器）：
 * - 4 条车道并排翻过一座竖立的圆润高拱：沿 180° 掉头路径，拱脚贴地，以 S 形曲线平滑翘起，
 *   中间是平缓的拱顶；横截面是左右对称的穹面（中间车道高、两侧低），每条车道按穹面斜率倾斜；
 * - 剩下 1 条车道在拱洞里沿同一条掉头路径贴地穿过，位于弯道内侧。
 * 入口和出口仍在地面上，与普通 180° 掉头一致。
 */
function sampleRainbowSurfaces(def: PieceDef, entry: Pose, flip: boolean, trackWidth: number): LaneSurface[] {
  const laneWidth = trackWidth / 5;
  const groupHalf = laneWidth * 2;
  // 拱腿弯曲得厉害，长度加倍只为让采样密度翻倍（路径仍由 t 决定），拱面因此更圆滑
  const flatDef: PieceDef = { ...def, length: def.length * 2, height: { kind: "flat" }, roll: undefined, special: undefined };
  const side = flip ? -1 : 1;
  const surfaces: LaneSurface[] = [];
  // 上层四车道整体位于弯道外侧（未镜像时靠右），给内侧的下层车道让出拱洞
  for (let k = 0; k < 4; k++) {
    // lateral 是车道中心相对上层数组中心的横向偏移（左为正），镜像时跟着翻到另一侧
    const lateral = side * (k - 2) * laneWidth;
    const domeRadius = groupHalf / Math.sin(degToRad(RAINBOW_DOME_EDGE_DEG));
    const lane = samplePiece(flatDef, entry, flip, laneWidth);
    for (const list of [lane.centerline, lane.left, lane.right]) {
      for (const s of list) {
        // 穹面与拱形同步出现：拱脚处路面保持水平，与地面车道平顺衔接
        const dome = rainbowArch(s.t);
        // 圆弧穹面左右对称：离中心越远越低、越倾斜；左侧车道左低右高（roll 为负），右侧车道相反
        const arc = lateral / domeRadius;
        s.z = entry.z + RAINBOW_RISE * rainbowArch(s.t) - domeRadius * 10 * (1 - Math.cos(arc)) * dome;
        s.roll = -radToDeg(arc) * dome;
      }
    }
    shiftLateral(lane, lateral - (side * laneWidth) / 2);
    surfaces.push(...splitLaneSurfaces(lane, laneWidth, 1, 0));
  }
  // 下层一条车道：贴地的 180° 掉头，从拱洞里穿过
  const lower = samplePiece(flatDef, entry, flip, laneWidth);
  shiftLateral(lower, side * laneWidth * 2);
  surfaces.push(...splitLaneSurfaces(lower, laneWidth, 1, 0));
  return surfaces;
}

/** 把一组采样点沿行进方向的左侧法线整体平移若干厘米 */
function shiftLateral(samples: PieceSamples, offsetCm: number): void {
  for (const list of [samples.centerline, samples.left, samples.right]) {
    for (const s of list) {
      const a = degToRad(s.heading + 90);
      s.x += offsetCm * Math.cos(a);
      s.y += offsetCm * Math.sin(a);
    }
  }
  samples.outline = [...samples.left.map(toPoint), ...samples.right.map(toPoint).reverse()];
}

/** 赛道起点的位姿 */
export function originPose(): Pose {
  return { x: 0, y: 0, heading: 0, z: 0, roll: 0 };
}

interface LocalPoint {
  x: number;
  y: number;
  /** 切线方向（度） */
  angle: number;
}

/** 平面路径在比例 t 处的局部坐标。未镜像时 arc 向左弯，s 向 shift 的方向横移 */
export function pathPoint(path: PathSpec, t: number): LocalPoint {
  switch (path.kind) {
    case "line":
      return { x: path.length * t, y: 0, angle: 0 };
    case "arc": {
      const a = degToRad(path.angle * t);
      return {
        x: path.radius * Math.sin(a),
        y: path.radius * (1 - Math.cos(a)),
        angle: path.angle * t,
      };
    }
    case "s": {
      // 三次平滑过渡：起点和终点的切线都沿行进方向
      const y = path.shift * t * t * (3 - 2 * t);
      const dy = path.shift * 6 * t * (1 - t);
      return { x: path.length * t, y, angle: radToDeg(Math.atan2(dy, path.length)) };
    }
  }
}

/** 路径出口相对入口的转角（度，未镜像） */
export function pathTurn(path: PathSpec): number {
  return path.kind === "arc" ? path.angle : 0;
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
      return height.amplitude * Math.sin(2 * Math.PI * height.cycles * t);
    case "drop":
      // 落差发生在模块末端；height 为 0 时表示直接落到地面
      if (t < 1) return 0;
      return -(height.height > 0 ? height.height : entryZ);
    case "profile": {
      const n = height.samples.length;
      if (n < 2) return 0;
      const p = t * (n - 1);
      const i = Math.min(Math.floor(p), n - 2);
      return height.samples[i] + (height.samples[i + 1] - height.samples[i]) * (p - i);
    }
  }
}

/** 横坡角在比例 t 处的值（度） */
export function rollAt(roll: RollSpec | undefined, t: number): number {
  if (roll === undefined) return 0;
  return typeof roll === "number" ? roll : roll.from + (roll.to - roll.from) * t;
}

/** 渐变横坡在出口处累计的翻滚角；固定横坡不累计 */
export function rollDelta(roll: RollSpec | undefined): number {
  return roll && typeof roll !== "number" ? roll.to - roll.from : 0;
}

/** 模块出口相对入口的高度变化（毫米） */
export function heightDelta(height: HeightSpec, entryZ: number): number {
  return heightAt(height, 1, entryZ);
}

/**
 * 已知出口高度时反推入口高度，用于模块反向接到另一个模块上的情况。
 * 落到地面的断崖出口恒为 0，无法反推，按地面处理。
 */
export function entryZFromExit(height: HeightSpec, exitZ: number): number {
  if (height.kind === "drop" && height.height === 0) return 0;
  return exitZ - heightAt(height, 1, 0);
}

/** 采样点数量：约每 5 厘米一个，限制在 8～60 个 */
export function sampleCount(length: number): number {
  return Math.min(60, Math.max(8, Math.ceil(length / 5)));
}

/** 把模块的局部路径推进到底，返回出口位姿 */
export function advance(entry: Pose, def: PieceDef, flip: boolean): Pose {
  const end = pathPoint(def.path, 1);
  const sign = flip ? -1 : 1;
  const [dx, dy] = rotate(end.x, end.y * sign, entry.heading);
  return {
    x: entry.x + dx,
    y: entry.y + dy,
    heading: entry.heading + pathTurn(def.path) * sign,
    z: entry.z + heightDelta(def.height, entry.z),
    roll: entry.roll + rollDelta(def.roll) * sign,
  };
}

/** 采样一个模块：中心线、左右边缘和占地轮廓 */
export function samplePiece(def: PieceDef, entry: Pose, flip: boolean, trackWidth: number): PieceSamples {
  const sign = flip ? -1 : 1;
  const half = trackWidth / 2;
  const count = sampleCount(def.length);
  const centerline: Sample[] = [];
  const left: Sample[] = [];
  const right: Sample[] = [];

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = pathPoint(def.path, t);
    const [wx, wy] = rotate(p.x, p.y * sign, entry.heading);
    const normal = p.angle + 90;
    const z = entry.z + heightAt(def.height, t, entry.z);
    const roll = entry.roll + rollAt(def.roll, t) * sign;
    const heading = entry.heading + p.angle * sign;
    centerline.push({ x: entry.x + wx, y: entry.y + wy, z, roll, heading, t });
    left.push(edgePoint(p, normal, half, entry, sign, z, roll, heading, t));
    right.push(edgePoint(p, normal, -half, entry, sign, z, roll, heading, t));
  }

  const surfaces = def.special === "rainbow" ? sampleRainbowSurfaces(def, entry, flip, trackWidth) : undefined;

  return {
    entry,
    exit: advance(entry, def, flip),
    centerline,
    left,
    right,
    outline: [...left.map(toPoint), ...right.map(toPoint).reverse()],
    surfaces,
  };
}

function edgePoint(
  p: LocalPoint,
  normal: number,
  offset: number,
  entry: Pose,
  sign: number,
  z: number,
  roll: number,
  heading: number,
  t: number,
): Sample {
  // 先在未镜像的局部坐标里沿法线偏移，再整体镜像并旋转到世界坐标；
  // 镜像后「左边缘」落到赛道的另一侧，与弯道方向一致
  const a = degToRad(normal);
  const lx = p.x + offset * Math.cos(a);
  const ly = p.y + offset * Math.sin(a);
  const [wx, wy] = rotate(lx, ly * sign, entry.heading);
  return { x: entry.x + wx, y: entry.y + wy, z, roll, heading, t };
}

function toPoint(s: Sample): Point {
  return { x: s.x, y: s.y };
}

/** 五条车道之间的视觉间隙（厘米）。真实赛道车道紧贴，这里留出细缝让分层和相邻车道一眼可辨。 */
export const LANE_GAP_CM = 0.5;

function lerpSample(right: Sample, left: Sample, ratio: number, trackWidth: number, centerRatio = ratio): Sample {
  const roll = right.roll + (left.roll - right.roll) * ratio;
  return {
    x: right.x + (left.x - right.x) * ratio,
    y: right.y + (left.y - right.y) * ratio,
    z: right.z + (left.z - right.z) * ratio,
    roll,
    heading: right.heading + (left.heading - right.heading) * ratio,
    t: right.t + (left.t - right.t) * ratio,
    // 记录车道中心在整块赛道里的横向位置，横坡高差由渲染器按真实比例换算
    lateralOffsetCm: (centerRatio * 2 - 1) * (trackWidth / 2),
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
  for (let lane = 0; lane < laneCount; lane++) {
    const lo = (lane * laneWidth + gap / 2) / trackWidth;
    const hi = ((lane + 1) * laneWidth - gap / 2) / trackWidth;
    const centerRatio = (lo + hi) / 2;
    const centerline: Sample[] = [];
    const left: Sample[] = [];
    const right: Sample[] = [];
    for (let i = 0; i < samples.centerline.length; i++) {
      const r = samples.right[i]!;
      const l = samples.left[i]!;
      centerline.push(lerpSample(r, l, centerRatio, trackWidth, centerRatio));
      right.push(lerpSample(r, l, lo, trackWidth, centerRatio));
      left.push(lerpSample(r, l, hi, trackWidth, centerRatio));
    }
    // 注意不能原地 reverse：right 本身要保持「沿行进方向」的点序，供 3D 逐截面取点
    surfaces.push({ lane, centerline, left, right, outline: [...left, ...[...right].reverse()] });
  }
  return surfaces;
}
