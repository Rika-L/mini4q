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
}

export interface Point {
  x: number;
  y: number;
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

  return {
    entry,
    exit: advance(entry, def, flip),
    centerline,
    left,
    right,
    outline: [...left.map(toPoint), ...right.map(toPoint).reverse()],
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
