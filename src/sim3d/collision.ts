import type { KLVisualScene } from "@/jiangmen/types";
import type { Vec3 } from "./freebody-types";

/** Junction units are centimetres; three.js world units are metres. */
export const UNIT_SCALE = 0.01;

export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  normal: Vec3;
  uid: string;
  kind: "road" | "wall";
  /** Internal guide rail that the chassis can roll over (loop changers). */
  crossable: boolean;
  laneIndex: number | null;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** 1 / 有向面积；退化三角形为 0，供 pointInTriangle2D 复用。 */
  invArea: number;
}

const CELL_SIZE = 0.4;
const MAX_INDEXED_CELL_SPAN = 64;
const CORRIDOR_LATERAL_PROBES = [-0.9, -0.45, 0, 0.45, 0.9];
const normalScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** corridorNormal 每次探测读到的法线只用于比较，命中后写回该缓冲，避免 20 次探测各分配一次。 */
const corridorNormalScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** corridorNormal 的探测位置与零速度跨 20 次探测复用；resolveWalls 只读速度，结果法线另存 scratch。 */
const corridorProbeScratch: Vec3 = { x: 0, y: 0, z: 0 };
const zeroVelocityScratch: Vec3 = { x: 0, y: 0, z: 0 };
/** 最近点结果由 resolveWalls 同步读取三个分量，跨三角形复用避免每次接触分配一个临时向量。 */
const closestPointScratch: Vec3 = { x: 0, y: 0, z: 0 };
function copyInto(out: Vec3, source: Vec3): Vec3 {
  out.x = source.x;
  out.y = source.y;
  out.z = source.z;
  return out;
}
const normalKey = (value: number) => Math.round(value * 20) + 32;

export interface WallResolution {
  contacts: number;
  uid: string | null;
  normal: Vec3 | null;
  impulse: number;
}

const makeWallResolution = (): WallResolution => ({ contacts: 0, uid: null, normal: null, impulse: 0 });

function safeProperty(entity: object, property: string): unknown {
  try {
    return (entity as Record<string, unknown>)[property];
  } catch {
    return undefined;
  }
}

function toWorld(point: object): Vec3 | null {
  const x = safeProperty(point, "x");
  const y = safeProperty(point, "y");
  const z = safeProperty(point, "z");
  if (!Number.isFinite(x) || !Number.isFinite(y) || (z != null && !Number.isFinite(z))) return null;
  return {
    x: (x as number) * UNIT_SCALE,
    y: ((z as number) ?? 0) * UNIT_SCALE,
    z: (y as number) * UNIT_SCALE,
  };
}

function makeTriangle(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  uid: string,
  kind: Triangle["kind"],
  laneIndex: number | null,
  crossable: boolean,
): Triangle | null {
  // 先以 a 为基准平移并归一化到最大边，再算叉积。极端有限坐标直接相减/
  // 相乘会溢出成 Infinity-Infinity=NaN，让法线变成 NaN 污染墙面求解；
  // 缩放不改变方向，正常坐标下结果与原来一致。
  const abxRaw = b.x - a.x;
  const abyRaw = b.y - a.y;
  const abzRaw = b.z - a.z;
  const acxRaw = c.x - a.x;
  const acyRaw = c.y - a.y;
  const aczRaw = c.z - a.z;
  const scale = Math.max(
    Math.abs(abxRaw), Math.abs(abyRaw), Math.abs(abzRaw),
    Math.abs(acxRaw), Math.abs(acyRaw), Math.abs(aczRaw),
  );
  if (!Number.isFinite(scale)) return null;
  const inv = scale > 0 ? 1 / scale : 1;
  const abx = abxRaw * inv;
  const aby = abyRaw * inv;
  const abz = abzRaw * inv;
  const acx = acxRaw * inv;
  const acy = acyRaw * inv;
  const acz = aczRaw * inv;
  let rawX = aby * acz - abz * acy;
  let rawY = abz * acx - abx * acz;
  let rawZ = abx * acy - aby * acx;
  // Face winding is not authoritative: flip downward normals so the road always has an up normal.
  if (rawY < 0) {
    rawX = -rawX;
    rawY = -rawY;
    rawZ = -rawZ;
  }
  const length = Math.hypot(rawX, rawY, rawZ);
  // 退化三角形（重复顶点或共线）没有可用法线，且最近点投影会出现 0/0；
  // 保留它会让墙面求解把 NaN 写进车辆位置。直接从碰撞世界丢弃。
  // 判定阈值同样按边长归一化：极端坐标下归一化后的叉积会整体缩小，
  // 但方向仍然有效（如 MAX_VALUE 量级的平坦三角面）。
  if (!(length > 1e-12 / Math.max(1, scale))) return null;
  const normal: Vec3 = { x: rawX / length, y: rawY / length, z: rawZ / length };
  if (!Number.isFinite(normal.x + normal.y + normal.z)) return null;
  const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
  const invArea = Math.abs(area) < 1e-12 ? 0 : 1 / area;
  return {
    a, b, c, normal, uid, kind, laneIndex, crossable,
    minX: Math.min(a.x, b.x, c.x), maxX: Math.max(a.x, b.x, c.x),
    minY: Math.min(a.y, b.y, c.y), maxY: Math.max(a.y, b.y, c.y),
    minZ: Math.min(a.z, b.z, c.z), maxZ: Math.max(a.z, b.z, c.z),
    invArea,
  };
}

/** Spatial hash over wall/road triangles so physics never scans the whole scene. */
export class CollisionWorld {
  readonly triangles: Triangle[] = [];
  private readonly grid = new Map<number, Map<number, number[]>>();
  private readonly oversizedTriangles: number[] = [];
  /** near() 的复用缓冲：物理子步每秒调用数百次，调用方只同步遍历一次结果。 */
  private readonly nearScratch: Triangle[] = [];
  private readonly nearSeen = new Set<number>();
  /** resolveWalls 的复用缓冲：每个物理子步都会调用，避免重复分配法线数组。 */
  private readonly normalsScratch: Vec3[] = [];
  private readonly frictionNormalsScratch: Vec3[] = [];
  private readonly correctionsScratch = new Map<string, Map<number, { normal: Vec3; penetration: number }>>();
  private readonly correctionMapsPool: Array<Map<number, { normal: Vec3; penetration: number }>> = [];
  private correctionMapsCursor = 0;
  /** corridorNormal 探测共用：20 次探测只读结果，跨探测复用。 */
  private readonly corridorWallResult = makeWallResolution();

  constructor(scene: KLVisualScene) {
    // 场景面列表可能来自损坏的导入数据；非数组容器不能参与索引遍历，
    // 否则读取下标会触发 Proxy getter 抛错，令整个物理世界无法构建。
    // 顶层场景同样可能为空或损坏；先校验容器再读取面列表，按空世界处理。
    const sceneFaces = scene && typeof scene === "object" && !Array.isArray(scene) && Array.isArray(scene.faces)
      ? scene.faces
      : [];
    for (let faceIndex = 0; faceIndex < sceneFaces.length; faceIndex++) {
      const face = sceneFaces[faceIndex]!;
      if (!face || typeof face !== "object") continue;
      const kind: Triangle["kind"] | null =
        safeProperty(face, "type") === "road" ? "road" : safeProperty(face, "type") === "wall" ? "wall" : null;
      if (!kind) continue;
      if (kind === "road" && safeProperty(face, "drivable") === false) continue;
      const rawPoints: unknown = safeProperty(face, "points");
      if (!Array.isArray(rawPoints)) continue;
      const sourcePoints = rawPoints;
      const points = new Array<Vec3>(sourcePoints.length);
      let hasFinitePoints = true;
      for (let pointIndex = 0; pointIndex < sourcePoints.length; pointIndex++) {
        const source = sourcePoints[pointIndex]!;
        if (!source || typeof source !== "object") {
          hasFinitePoints = false;
          break;
        }
        const world = toWorld(source);
        if (!world) {
          hasFinitePoints = false;
          break;
        }
        points[pointIndex] = world;
      }
      if (!hasFinitePoints || points.length < 3) continue;
      const moduleId = safeProperty(face, "moduleId");
      const rawLaneIndex = safeProperty(face, "laneIndex");
      const uid = typeof moduleId === "string" ? moduleId : "";
      const laneIndex = typeof rawLaneIndex === "number" ? rawLaneIndex : null;
      const crossable = kind === "wall" && safeProperty(face, "crossable") === true;
      for (let index = 1; index < points.length - 1; index++) {
        const triangle = makeTriangle(points[0]!, points[index]!, points[index + 1]!, uid, kind, laneIndex, crossable);
        if (triangle) this.addTriangle(triangle);
      }
    }
  }

  private addTriangle(triangle: Triangle): void {
    const index = this.triangles.push(triangle) - 1;
    const minX = Math.floor(triangle.minX / CELL_SIZE);
    const maxX = Math.floor(triangle.maxX / CELL_SIZE);
    const minZ = Math.floor(triangle.minZ / CELL_SIZE);
    const maxZ = Math.floor(triangle.maxZ / CELL_SIZE);
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) ||
        !Number.isFinite(minZ) || !Number.isFinite(maxZ) ||
        // 极大有限坐标下相邻整数网格索引在浮点里相等，cx++/cz++ 永不前进，
        // 会让查询线程在这个循环里永久挂起。超出 2^53 的索引没有精确整数
        // 语义，直接改用全量扫描。
        Math.abs(minX) > Number.MAX_SAFE_INTEGER || Math.abs(maxX) > Number.MAX_SAFE_INTEGER ||
        Math.abs(minZ) > Number.MAX_SAFE_INTEGER || Math.abs(maxZ) > Number.MAX_SAFE_INTEGER ||
        maxX - minX > MAX_INDEXED_CELL_SPAN || maxZ - minZ > MAX_INDEXED_CELL_SPAN) {
      this.oversizedTriangles.push(index);
      return;
    }
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        let column = this.grid.get(cx);
        if (!column) {
          column = new Map();
          this.grid.set(cx, column);
        }
        const bucket = column.get(cz);
        if (bucket) bucket.push(index);
        else column.set(cz, [index]);
      }
    }
  }

  private near(x: number, z: number, radius: number): Triangle[] {
    const result = this.nearScratch;
    result.length = 0;
    // 查询坐标或半径可能来自数值发散的物理步；Infinity 会让下面的网格区间
    // 变成 [Infinity, Infinity] 并在 cz++ 时永不前进，直接卡死整个物理线程。
    // 非有限查询不做任何空间哈希探测，按“附近没有三角形”处理。
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius)) return result;
    const seen = this.nearSeen;
    const triangles = this.triangles;
    seen.clear();
    const oversizedTriangles = this.oversizedTriangles;
    for (let index = 0; index < oversizedTriangles.length; index++) {
      const triangleIndex = oversizedTriangles[index]!;
      seen.add(triangleIndex);
      result.push(triangles[triangleIndex]!);
    }
    const minX = Math.floor((x - radius) / CELL_SIZE);
    const maxX = Math.floor((x + radius) / CELL_SIZE);
    const minZ = Math.floor((z - radius) / CELL_SIZE);
    const maxZ = Math.floor((z + radius) / CELL_SIZE);
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) ||
        !Number.isFinite(minZ) || !Number.isFinite(maxZ) ||
        // 极大有限坐标下相邻整数网格索引在浮点里相等，cx++/cz++ 永不前进；
        // 超出 2^53 后整数也不再精确，统一改走无哈希的全量扫描。
        Math.abs(minX) > Number.MAX_SAFE_INTEGER || Math.abs(maxX) > Number.MAX_SAFE_INTEGER ||
        Math.abs(minZ) > Number.MAX_SAFE_INTEGER || Math.abs(maxZ) > Number.MAX_SAFE_INTEGER ||
        maxX - minX > MAX_INDEXED_CELL_SPAN || maxZ - minZ > MAX_INDEXED_CELL_SPAN) {
      for (let index = 0; index < triangles.length; index++) {
        if (seen.has(index)) continue;
        seen.add(index);
        result.push(triangles[index]!);
      }
      return result;
    }
    for (let cx = minX; cx <= maxX; cx++) {
      const column = this.grid.get(cx);
      if (!column) continue;
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = column.get(cz);
        if (!bucket) continue;
        for (let bucketIndex = 0; bucketIndex < bucket.length; bucketIndex++) {
          const index = bucket[bucketIndex]!;
          if (seen.has(index)) continue;
          seen.add(index);
          result.push(triangles[index]!);
        }
      }
    }
    return result;
  }

  /**
   * Find the road surface below a point using a downward ray. When several
   * overlapping layers exist (the lightning changer bridge over its lower
   * deck), `preferredY` selects the layer nearest the car's intended surface.
   * Without it the highest layer wins, which yanks a flat-lane car onto the
   * bridge overhead and makes it fall off the side.
   */
  sampleGround(x: number, z: number, fromY: number, maxDistance = 3, preferredY?: number): { y: number; normal: Vec3; uid: string; laneIndex: number | null } | null {
    // 目标高度可能来自数值发散的引导状态；非有限值会让每个候选分数变成 NaN，
    // 导致本可接触的路面被全部丢弃。退化为普通的“最近层”选择。
    if (preferredY !== undefined && !Number.isFinite(preferredY)) preferredY = undefined;
    if (!Number.isFinite(maxDistance) || maxDistance < 0) maxDistance = 3;
    // 查询点同样可能发散；非有限坐标无法落到任何三角面上，直接返回未命中，
    // 同时避免空间哈希区间退化成 Infinity 造成死循环。
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(fromY)) return null;
    let best: { y: number; normal: Vec3; uid: string; laneIndex: number | null } | null = null;
    let bestScore = Infinity;
    const nearbyRoad = this.near(x, z, CELL_SIZE);
    for (let triangleIndex = 0; triangleIndex < nearbyRoad.length; triangleIndex++) {
      const triangle = nearbyRoad[triangleIndex]!;
      if (triangle.kind !== "road") continue;
      if (x < triangle.minX - 1e-6 || x > triangle.maxX + 1e-6 || z < triangle.minZ - 1e-6 || z > triangle.maxZ + 1e-6) continue;
      const faceNormal = triangle.normal;
      const faceNormalY = faceNormal.y;
      const flip = faceNormalY < 0;
      const normalX = flip ? -faceNormal.x : faceNormal.x;
      const normalY = flip ? -faceNormalY : faceNormalY;
      const normalZ = flip ? -faceNormal.z : faceNormal.z;
      const denominator = normalY;
      if (Math.abs(denominator) < 0.05) continue;
      const anchor = triangle.a;
      const y = anchor.y - (normalX * (x - anchor.x) + normalZ * (z - anchor.z)) / denominator;
      const gap = fromY - y;
      if (gap < -0.02 || gap > maxDistance) continue;
      if (!pointInTriangle2D(x, z, triangle)) continue;
      // The gap filter above already discards layers the car cannot touch.
      // Among the reachable ones, prefer a surface at or below the car over
      // one a few centimetres above it when a stale guide height is close.
      const score = preferredY === undefined
        ? gap
        : Math.abs(y - preferredY) + Math.max(0, y - fromY) * 4;
      if (score < bestScore) {
        bestScore = score;
        // 只在胜出的三角形上分配法线：调用方跨子步持有该对象引用，不能复用临时缓冲。
        const normal = flip
          ? { x: normalX, y: normalY, z: normalZ }
          : faceNormal;
        best = { y, normal, uid: triangle.uid, laneIndex: triangle.laneIndex };
      }
    }
    return best;
  }

  /**
   * Push a spherical car body out of nearby walls. Returns the number of contacts.
   * Uses two-sided triangle normals: a wall constrains from whichever side the car is on.
   */
  resolveWalls(
    position: Vec3,
    velocity: Vec3,
    radius: number,
    wallFriction: number,
    restitution: number,
    dt = 1 / 240,
    maxImpulse = Infinity,
    out?: WallResolution,
  ): WallResolution {
    let contacts = 0;
    let uid: string | null = null;
    let normal: Vec3 | null = null;
    // 负半径会让空间哈希区间反转，明明在墙内的车也探测不到任何墙面；按相同幅值处理。
    radius = Number.isFinite(radius) ? Math.abs(radius) : 0.05;
    // 恢复系数 >1 时墙面会放大法向速度：每个接触子步都凭空注入动能，
    // 让车在护栏间越弹越快甚至穿过墙体。物理上被动碰撞只能耗散能量，
    // 因此把上限钳到 1（完全弹性），正常调参区间 [0,1] 不受影响。
    const safeRestitution = Number.isFinite(restitution) ? Math.min(1, Math.max(0, restitution)) : 0;
    const normals = this.normalsScratch;
    const frictionNormals = this.frictionNormalsScratch;
    normals.length = 0;
    frictionNormals.length = 0;
    let impulse = 0;
    for (let pass = 0; pass < 2; pass++) {
      let touched = false;
      const corrections = this.correctionsScratch;
      corrections.clear();
      let previousUidKey = "";
      let previousByNormal: Map<number, { normal: Vec3; penetration: number }> | undefined;
      this.correctionMapsCursor = 0;
      const nearbyWalls = this.near(position.x, position.z, radius + 0.05);
      for (let triangleIndex = 0; triangleIndex < nearbyWalls.length; triangleIndex++) {
        const triangle = nearbyWalls[triangleIndex]!;
        if (triangle.kind !== "wall") continue;
        if (triangle.crossable) continue;
        if (position.y > triangle.maxY + radius || position.y < triangle.minY - radius) continue;
        const closest = closestPointOnTriangle(position, triangle);
        // 内联位置差，避免每个墙面三角形分配一个临时向量。
        const offsetX = position.x - closest.x;
        const offsetY = position.y - closest.y;
        const offsetZ = position.z - closest.z;
        const distance = Math.hypot(offsetX, offsetY, offsetZ);
        if (distance >= radius || distance < 1e-9) continue;

        let normal = normalScratch;
        normal.x = offsetX / distance;
        normal.y = offsetY / distance;
        normal.z = offsetZ / distance;
        // The car centre may be nearly coplanar with a thin wall; use the face normal then,
        // flipped to point from the triangle towards the car.
        if (distance < 0.002) {
          const sign = triangle.normal.x * offsetX + triangle.normal.y * offsetY + triangle.normal.z * offsetZ < 0 ? -1 : 1;
          normal.x = triangle.normal.x * sign;
          normal.y = triangle.normal.y * sign;
          normal.z = triangle.normal.z * sign;
        }
        if (normal.y < 0) {
          normal.x = -normal.x;
          normal.y = -normal.y;
          normal.z = -normal.z;
        }
        // A wall should not launch the car upwards; keep the correction horizontal where possible.
        const horizontal = Math.hypot(normal.x, normal.z);
        if (horizontal < 0.2) continue;
        normal.x /= horizontal;
        normal.y = 0;
        normal.z /= horizontal;

        let contactNormal: Vec3;
        if (distance < 0.002) {
          contactNormal = { x: normal.x, y: 0, z: normal.z };
        } else {
          const scale = 1 / Math.max(distance, 1e-6);
          contactNormal = { x: offsetX * scale, y: 0, z: offsetZ * scale };
        }
        const normalLength = Math.hypot(contactNormal.x, contactNormal.z);
        if (normalLength > 0.1) {
          contactNormal.x /= normalLength;
          contactNormal.z /= normalLength;
          normals.push(contactNormal);
          // Keep one representative per wall axis. Opposite normals come from
          // the two sides of one wall or two parallel rails; damping along
          // both would apply the same tangential loss twice.
          let tracked = false;
          for (let existingIndex = 0; existingIndex < frictionNormals.length; existingIndex++) {
            const existing = frictionNormals[existingIndex]!;
            if (Math.abs(existing.x * contactNormal.x + existing.z * contactNormal.z) > 0.95) {
              tracked = true;
              break;
            }
          }
          if (!tracked) {
            // Canonicalise the axis so a normal seen from the opposite side
            // produces the same tangential damping plane.
            const flip = contactNormal.x < 0 || (contactNormal.x === 0 && contactNormal.z < 0) ? -1 : 1;
            frictionNormals.push({ x: contactNormal.x * flip, y: 0, z: contactNormal.z * flip });
          }
          normal = contactNormal;
        }
        const penetration = Math.min(radius - distance, 0.02);
        touched = true;
        uid = triangle.uid || uid;
        // Dense wall meshes tessellate one physical barrier into many tiny
        // triangles. Applying the full push for every triangle sums the same
        // correction repeatedly and can launch the car across a narrow lane.
        // Keep only the deepest correction per wall/normal group in this pass.
        const uidKey = triangle.uid || "wall";
        let byNormal: Map<number, { normal: Vec3; penetration: number }> | undefined =
          uidKey === previousUidKey ? previousByNormal : corrections.get(uidKey);
        if (!byNormal) {
          byNormal = this.correctionMapsPool[this.correctionMapsCursor];
          if (!byNormal) {
            byNormal = new Map();
            this.correctionMapsPool.push(byNormal);
          }
          byNormal.clear();
          this.correctionMapsCursor++;
          corrections.set(uidKey, byNormal);
        }
        previousUidKey = uidKey;
        previousByNormal = byNormal;
        // 法线量化到 [-32, 32] 后用 64 进制打包，无碰撞且不用逐三角形拼字符串。
        const packedNormal = normalKey(normal.x) * 64 + normalKey(normal.z);
        const existing = byNormal.get(packedNormal);
        if (!existing || penetration > existing.penetration) {
          byNormal.set(packedNormal, { normal: { ...normal }, penetration });
        }
      }
      for (const byNormal of corrections.values()) {
        for (const correction of byNormal.values()) {
          const correctionNormal = correction.normal;
          position.x += correctionNormal.x * correction.penetration;
          position.z += correctionNormal.z * correction.penetration;
          const intoWall = velocity.x * correctionNormal.x + velocity.z * correctionNormal.z;
          if (intoWall < 0) {
            // Use the velocity still heading into the wall at correction time:
            // the same correction group can be encountered in both solver passes
            // and a stale value would apply the impulse twice.
            const rawImpulse = -intoWall;
            const affected = Number.isFinite(maxImpulse)
              ? maxImpulse * Math.tanh(rawImpulse / maxImpulse)
              : rawImpulse;
            if (affected > 0) {
              impulse = Math.max(impulse, affected);
              velocity.x += affected * (1 + safeRestitution) * correctionNormal.x;
              velocity.z += affected * (1 + safeRestitution) * correctionNormal.z;
            }
          }
        }
      }
      if (!touched) break;
      contacts++;
    }
    // 摩擦是耗散项；负值会让 exp(-f*dt)>1，把沿墙切向速度放大，
    // 在连续接触中指数级注入能量。负摩擦按零处理（无切向摩擦）。
    const safeWallFriction = Number.isFinite(wallFriction) ? Math.max(0, wallFriction) : 0;
    if (frictionNormals.length > 0 && safeWallFriction > 0) {
      const keep = Math.exp(-safeWallFriction * dt);
      // Removing each normal component in turn double-damps velocity in a
      // corner: the second projection sees a component already damped by the
      // first. Tangential friction should be one exponential decay applied to
      // the velocity that is actually free along all contacted wall planes.
      let freeX = velocity.x;
      let freeZ = velocity.z;
      for (let normalIndex = 0; normalIndex < frictionNormals.length; normalIndex++) {
        const normal = frictionNormals[normalIndex]!;
        const intoWall = freeX * normal.x + freeZ * normal.z;
        freeX -= intoWall * normal.x;
        freeZ -= intoWall * normal.z;
      }
      velocity.x = freeX * keep + (velocity.x - freeX);
      velocity.z = freeZ * keep + (velocity.z - freeZ);
    }
    if (normal === null && normals.length) {
      let sumX = 0;
      let sumZ = 0;
      for (let normalIndex = 0; normalIndex < normals.length; normalIndex++) {
        const item = normals[normalIndex]!;
        sumX += item.x;
        sumZ += item.z;
      }
      const length = Math.hypot(sumX, sumZ);
      normal = length > 0.1 ? { x: sumX / length, y: 0, z: sumZ / length } : normals[0]!;
    }
    const result = out ?? makeWallResolution();
    result.contacts = contacts;
    result.uid = uid;
    result.normal = normal;
    result.impulse = impulse;
    return result;
  }

  /**
   * Find the nearest wall delimiting the corridor ahead of the car.
   * Probes both sides as well as straight ahead so a corner is detected early.
   * Returns the inward normal (pointing into the drivable area).
   */
  corridorNormal(position: Vec3, forward: Vec3, radius: number, maxDistance = 1.2): Vec3 | null {
    // 探测位置或半径损坏时，空间哈希无法给出可信的最近墙面；按“前方无墙”处理，
    // 避免 resolveWalls 的半径兜底让损坏输入伪装成贴墙状态并误导转向。
    if (!position || typeof position !== "object" ||
        !Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z) ||
        !Number.isFinite(radius) || radius <= 0) return null;
    let bestScore = Infinity;
    let bestX = 0;
    let bestZ = 0;
    const probeRadius = radius * 0.9;
    const finiteForward = !!forward && typeof forward === "object" &&
      Number.isFinite(forward.x) && Number.isFinite(forward.z);
    const forwardLength = finiteForward ? Math.hypot(forward.x, forward.z) : 0;
    const forwardX = forwardLength > 1e-6 ? forward.x / forwardLength : 0;
    const forwardZ = forwardLength > 1e-6 ? forward.z / forwardLength : 1;
    const rightX = forwardZ;
    const rightZ = -forwardX;
    for (let step = 1; step <= 4; step++) {
      const distance = 0.16 + step * (maxDistance / 4);
      for (let lateralIndex = 0; lateralIndex < CORRIDOR_LATERAL_PROBES.length; lateralIndex++) {
        const lateral = CORRIDOR_LATERAL_PROBES[lateralIndex]!;
        corridorProbeScratch.x = position.x + forwardX * distance + rightX * lateral;
        corridorProbeScratch.y = position.y;
        corridorProbeScratch.z = position.z + forwardZ * distance + rightZ * lateral;
        zeroVelocityScratch.x = 0;
        zeroVelocityScratch.y = 0;
        zeroVelocityScratch.z = 0;
        const result = this.resolveWalls(corridorProbeScratch, zeroVelocityScratch, probeRadius, 0, 0, 1 / 240, Infinity, this.corridorWallResult);
        if (!result.normal) continue;
        const raw = result.normal;
        const toCarX = position.x - corridorProbeScratch.x;
        const toCarZ = position.z - corridorProbeScratch.z;
        const sign = raw.x * toCarX + raw.z * toCarZ < 0 ? -1 : 1;
        // Keep the normal closest to the car and roughly perpendicular to the heading.
        const score = distance + Math.abs(lateral) * 0.3;
        if (score < bestScore) {
          bestScore = score;
          bestX = raw.x * sign;
          bestZ = raw.z * sign;
        }
      }
      if (bestScore !== Infinity) break;
    }
    if (bestScore === Infinity) return null;
    corridorNormalScratch.x = bestX;
    corridorNormalScratch.z = bestZ;
    return corridorNormalScratch;
  }

}

function pointInTriangle2D(x: number, z: number, triangle: Triangle): boolean {
  if (triangle.invArea === 0) return false;
  const { a, b, c } = triangle;
  const invArea = triangle.invArea;
  const s = ((b.x - x) * (c.z - z) - (c.x - x) * (b.z - z)) * invArea;
  const t = ((c.x - x) * (a.z - z) - (a.x - x) * (c.z - z)) * invArea;
  const u = 1 - s - t;
  return s >= -1e-4 && t >= -1e-4 && u >= -1e-4;
}

function closestPointOnTriangle(point: Vec3, triangle: Triangle): Vec3 {
  const out = closestPointScratch;
  // 内联向量减法：该函数随墙面三角形逐次调用，避免每个调用分配 4~5 个临时向量。
  const vertexA = triangle.a;
  const vertexB = triangle.b;
  const vertexC = triangle.c;
  const abx = vertexB.x - vertexA.x;
  const aby = vertexB.y - vertexA.y;
  const abz = vertexB.z - vertexA.z;
  const acx = vertexC.x - vertexA.x;
  const acy = vertexC.y - vertexA.y;
  const acz = vertexC.z - vertexA.z;
  const apx = point.x - vertexA.x;
  const apy = point.y - vertexA.y;
  const apz = point.z - vertexA.z;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return copyInto(out, vertexA);
  const bpx = point.x - vertexB.x;
  const bpy = point.y - vertexB.y;
  const bpz = point.z - vertexB.z;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return copyInto(out, vertexB);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    out.x = vertexA.x + abx * v; out.y = vertexA.y + aby * v; out.z = vertexA.z + abz * v;
    return out;
  }
  const cpx = point.x - vertexC.x;
  const cpy = point.y - vertexC.y;
  const cpz = point.z - vertexC.z;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return copyInto(out, vertexC);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    out.x = vertexA.x + acx * w; out.y = vertexA.y + acy * w; out.z = vertexA.z + acz * w;
    return out;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    out.x = vertexB.x + (vertexC.x - vertexB.x) * w;
    out.y = vertexB.y + (vertexC.y - vertexB.y) * w;
    out.z = vertexB.z + (vertexC.z - vertexB.z) * w;
    return out;
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  out.x = vertexA.x + abx * v + acx * w;
  out.y = vertexA.y + aby * v + acy * w;
  out.z = vertexA.z + abz * v + acz * w;
  return out;
}


