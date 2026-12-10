import type { KLLayout, KLVisualScene } from "@/jiangmen/types";

/**
 * 从江门 Canvas 同源场景提取碰撞几何。
 *
 * 只读场景的 faces，不修改任何江门渲染代码。视觉仍用原始高模，
 * 碰撞只取 road / wall / base / underside 面，去掉标线与接缝装饰面。
 */

/** 世界单位换算：江门内部坐标 × 0.01 = three.js 米 */
export const SIM_UNIT_SCALE = 0.01;

/** 参与碰撞的面类型 */
// 只用可见 road 面做地面碰撞；wall/base/underside 会把贴路面的车卡住
const COLLISION_FACE_TYPES = new Set(["road"]);

export interface CollisionMesh {
  /** 顶点，三个分量一组（米） */
  vertices: Float32Array;
  /** 三角面索引 */
  indices: Uint32Array;
  /** 按模块分组的三角面偏移：uid → [start, end] 索引区间 */
  moduleRanges: Map<string, [number, number]>;
  /** 三角面总数 */
  faceCount: number;
}

/**
 * 把多边形面扇形三角化，返回可直接交给 Rapier TrimeshCollider 的数据。
 *
 * 坐标映射与 buildVisualGeometry 完全一致：(KL.x, KL.z, KL.y) × 0.01，
 * y 不取负，保证碰撞体与可见路面对齐。
 */
export function buildCollisionMesh(scene: KLVisualScene): CollisionMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const moduleRanges = new Map<string, [number, number]>();

  for (const face of scene.faces || []) {
    if (!COLLISION_FACE_TYPES.has(String(face.type ?? "road"))) continue;
    const points = face.points || [];
    if (points.length < 3) continue;

    const world: Array<[number, number, number]> = [];
    for (const point of points) {
      const x = Number(point.x);
      const y = Number(point.y);
      const z = point.z == null ? 0 : Number(point.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) break;
      world.push([x * SIM_UNIT_SCALE, z * SIM_UNIT_SCALE, y * SIM_UNIT_SCALE]);
    }
    if (world.length < 3) continue;

    const uid = typeof face.moduleId === "string" ? face.moduleId : "";
    const start = indices.length;
    const base = vertices.length / 3;
    for (const point of world) vertices.push(point[0], point[1], point[2]);
    for (let index = 1; index < world.length - 1; index++) {
      indices.push(base, base + index, base + index + 1);
    }
    const end = indices.length;
    if (uid) {
      const existing = moduleRanges.get(uid);
      if (existing) moduleRanges.set(uid, [existing[0], end]);
      else moduleRanges.set(uid, [start, end]);
    }
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    moduleRanges,
    faceCount: indices.length / 3,
  };
}

/** 起点：取中间车道线的首个点，换算到世界坐标与朝向（弧度） */
export function startPose(layout: KLLayout | null): { position: [number, number, number]; yaw: number } | null {
  const line = layout?.lanes?.[2]?.points;
  if (!line || line.length < 2) return null;
  const first = line[0]!;
  const second = line[1]!;
  const dx = (second.x - first.x) * SIM_UNIT_SCALE;
  const dz = (second.y - first.y) * SIM_UNIT_SCALE;
  const yaw = Math.atan2(dx, dz);
  const z = (first.z ?? 0) * SIM_UNIT_SCALE;
  // 车体中心略高于路面，靠重力落到 trimesh 上（薄面碰撞需要一点余量）
  const centerHeight = 0.045;
  return { position: [first.x * SIM_UNIT_SCALE, z + centerHeight, first.y * SIM_UNIT_SCALE], yaw };
}
