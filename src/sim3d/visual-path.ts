import type { KLVisualScene } from "@/jiangmen/types";
import { SIM_UNIT_SCALE } from "./colliders";

/**
 * 从江门 Canvas 同源场景的 road 面重建逐车道三维路径。
 *
 * 与只含平面坐标的 KLLayout.lanes 不同，road 面的四角点带真实视觉高度：
 * 坡道沿行进方向起伏、横坡整体倾斜、彩虹换道器的 4 条翻顶车道爬到高处再倒扣。
 * 因此小车沿这条路径行驶时，会自然贴合可见路面。
 *
 * 不修改江门任何渲染代码，只读取场景数据。
 */

export interface VisualPathPoint {
  x: number;
  y: number;
  z: number;
  /** 该点所属模块 */
  uid: string;
  /** 车道号 0～4 */
  lane: number;
  /** 路面法线（three.js 世界坐标），用于车身翻滚姿态 */
  normal: [number, number, number];
}

export interface VisualLanePath {
  lane: number;
  points: VisualPathPoint[];
  length: number;
}

const toWorld = (point: { x: number; y: number; z?: number }): [number, number, number] => [
  point.x * SIM_UNIT_SCALE,
  (point.z ?? 0) * SIM_UNIT_SCALE,
  point.y * SIM_UNIT_SCALE,
];

function cross(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: [number, number, number]): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

/**
 * 提取每条车道的三维中心线。
 *
 * 每个 road 面是 [leftFrom, leftTo, rightTo, rightFrom] 四边形，
 * 取左右边中点作为该段中心点，按模块在场景中的顺序连接。
 */
export function buildVisualLanePaths(scene: KLVisualScene, laneCount = 5): VisualLanePath[] {
  const byLane: VisualLanePath[] = Array.from({ length: laneCount }, (_, lane) => ({ lane, points: [], length: 0 }));

  for (const face of scene.faces || []) {
    if (face.type !== "road") continue;
    const lane = face.laneIndex;
    if (lane == null || lane < 0 || lane >= laneCount) continue;
    if (!face.points || face.points.length < 4) continue;
    const uid = face.moduleId ?? "";

    // quad: leftFrom, leftTo, rightTo, rightFrom
    const leftFrom = toWorld(face.points[0]!);
    const leftTo = toWorld(face.points[1]!);
    const rightTo = toWorld(face.points[2]!);
    const rightFrom = toWorld(face.points[3]!);
    const mid = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [
      (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
    ];
    const centerFrom = mid(leftFrom, rightFrom);
    const centerTo = mid(leftTo, rightTo);

    // 路面法线：沿行进方向 × 横向，保证朝上（彩虹翻顶时会朝下，这是正确的）
    const forward: [number, number, number] = [centerTo[0] - centerFrom[0], centerTo[1] - centerFrom[1], centerTo[2] - centerFrom[2]];
    const lateral: [number, number, number] = [rightFrom[0] - leftFrom[0], rightFrom[1] - leftFrom[1], rightFrom[2] - leftFrom[2]];
    const normal = normalize(cross(forward, lateral));

    const path = byLane[lane]!;
    const previous = path.points.at(-1);
    if (!previous || Math.hypot(centerFrom[0] - previous.x, centerFrom[2] - previous.z) > 1e-4) {
      path.points.push({ x: centerFrom[0], y: centerFrom[1], z: centerFrom[2], uid, lane, normal });
    }
    path.points.push({ x: centerTo[0], y: centerTo[1], z: centerTo[2], uid, lane, normal });
  }

  for (const path of byLane) {
    let length = 0;
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1]!;
      const b = path.points[i]!;
      length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    path.length = length;
  }
  return byLane;
}

/** 按弧长取三维路径点 */
export function sampleVisualPath(path: VisualLanePath, distance: number): VisualPathPoint | null {
  if (path.points.length === 0) return null;
  let remaining = Math.max(0, Math.min(distance, path.length));
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1]!;
    const b = path.points[i]!;
    const segment = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (remaining <= segment || i === path.points.length - 1) {
      const t = segment > 1e-9 ? remaining / segment : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        uid: t < 0.5 ? a.uid : b.uid,
        lane: a.lane,
        normal: [
          a.normal[0] + (b.normal[0] - a.normal[0]) * t,
          a.normal[1] + (b.normal[1] - a.normal[1]) * t,
          a.normal[2] + (b.normal[2] - a.normal[2]) * t,
        ],
      };
    }
    remaining -= segment;
  }
  return path.points[0]!;
}
