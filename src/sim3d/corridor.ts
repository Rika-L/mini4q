import type { KLVisualScene } from "@/jiangmen/types";
import type { Vec3 } from "./freebody-types";
import { findMusasabiFlightZones } from "./musasabi-flight";

/**
 * Geometric corridor guide built ONLY from shared edges of visible road faces.
 *
 * It deliberately does not read piece entries/exits, module ids, lane indices or
 * layout order. Reversing a piece changes none of these face adjacencies, so the
 * guide is stable under reverse/flip operations. The car itself remains a free
 * dynamic body: this guide only supplies a steering target, while gravity,
 * acceleration and wall constraints come from the physics integrator.
 */

interface FaceNode {
  center: Vec3;
  entry: Vec3;
  exit: Vec3;
  neighbors: number[];
}

const distance2D = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };
const walkHeadingScratch: Vec3 = { x: 0, y: 0, z: 0 };
const scorePosition: Vec3 = { x: 0, y: 0, z: 0 };
const scoreDistance = (point: Vec3): number => {
  const dx = point.x - scorePosition.x;
  const dy = (point.y - scorePosition.y) * 1.5;
  const dz = point.z - scorePosition.z;
  return dx * dx + dy * dy + dz * dz;
};
const CELL = 0.02;
const SEARCH_RADIUS_SQ = 1.2 * 1.2;

function cellKey(cx: number, cz: number, cy: number): string {
  return `${cx},${cz},${cy}`;
}

function nearbyKeys(point: Vec3): string[] {
  const cx = Math.round(point.x / CELL);
  const cz = Math.round(point.z / CELL);
  const cy = Math.round(point.y / CELL);
  const keys = nearbyKeysScratch;
  keys.length = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) keys.push(cellKey(cx + dx, cz + dz, cy + dy));
    }
  }
  return keys;
}

const nearbyKeysScratch: string[] = [];

export class CorridorGuide {
  readonly waypoints: Vec3[] = [];
  private cursor = 0;
  private currentTargetY = 0;

  /** Height of the guide waypoint nearest the car, for layer disambiguation. */
  get targetY(): number {
    return this.currentTargetY;
  }

  /**
   * Update only the lane height without changing the steering cursor. This
   * lets ground sampling follow a lane swap even when steering is disabled
   * (wall contact, low speed or a paused car).
   */
  syncHeight(position: Vec3): void {
    if (this.waypoints.length === 0) return;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) return;
    let bestIndex = this.cursor;
    let bestDistance = Infinity;
    // 只比较相对远近，用平方距离避免每个候选点做三次分量平方再开方。
    // 阈值 1.2 同样用平方值比较，选取结果与原实现一致。
    const from = Math.max(0, this.cursor - 40);
    const to = Math.min(this.waypoints.length - 1, this.cursor + 40);
    for (let index = from; index <= to; index++) {
      const point = this.waypoints[index]!;
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) continue;
      const dx = point.x - position.x;
      const dy = (point.y - position.y) * 1.5;
      const dz = point.z - position.z;
      const distance = dx * dx + dy * dy + dz * dz;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    // A nearby lower-deck waypoint can win inside the cursor window while the
    // car is physically on the upper deck of an overlapping changer. The
    // correct upper waypoint may sit just past the window, so a height
    // mismatch must trigger the same full scan targetAhead() uses before we
    // hand this layer guess to ground sampling.
    const heightMismatch = Math.abs(this.waypoints[bestIndex]!.y - position.y) > 0.3;
    if (bestDistance > SEARCH_RADIUS_SQ || heightMismatch) {
      bestDistance = Infinity;
      for (let index = 0; index < this.waypoints.length; index++) {
        const point = this.waypoints[index]!;
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) continue;
        const dx = point.x - position.x;
        const dy = (point.y - position.y) * 1.5;
        const dz = point.z - position.z;
        const distance = dx * dx + dy * dy + dz * dz;
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      }
    }
    const best = this.waypoints[bestIndex]!;
    this.currentTargetY = Number.isFinite(best.y) ? best.y : 0;
  }

  private constructor(waypoints: Vec3[]) {
    this.waypoints = waypoints;
  }

  /** Build and connect road-face nodes, optionally restricted to one lane.
   * Returns the centers of faces belonging to `startUid` for start selection. */
  private static buildNodes(
    scene: KLVisualScene,
    lane?: number,
    startUid?: string,
    startLane?: number,
  ): { nodes: FaceNode[]; startCenters: Vec3[] } {
    const nodes: FaceNode[] = [];
    const ends = new Map<string, number[]>();
    const startCenters: Vec3[] = [];
    const register = (key: string, index: number): void => {
      const bucket = ends.get(key);
      if (bucket) bucket.push(index);
      else ends.set(key, [index]);
    };
    // 顶层场景可能来自损坏的导入/props；先校验容器再读取面列表，
    // 畸形输入按无可用面处理，生成空引导而不是抛错中断。
    const sceneFaces = scene && typeof scene === "object" && !Array.isArray(scene) && Array.isArray(scene.faces)
      ? scene.faces
      : [];
    for (let faceIndex = 0; faceIndex < sceneFaces.length; faceIndex++) {
      const face = sceneFaces[faceIndex]!;
      if (!face || typeof face !== "object" || face.type !== "road") continue;
      const raw: unknown = face.points;
      if (!Array.isArray(raw) || raw.length < 4) continue;
      // Decorative elevated decks (e.g. loop changer canopies) are visible
      // road but are not drivable; they must not become steering waypoints.
      // CollisionWorld applies the same filter for ground sampling.
      if (face.drivable === false) continue;
      if (lane !== undefined && face.laneIndex !== lane) continue;
      let hasFiniteVertices = true;
      for (let vertexIndex = 0; vertexIndex < 4; vertexIndex++) {
        const point = raw[vertexIndex]!;
        if (!point || typeof point !== "object" ||
            !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
          hasFiniteVertices = false;
          break;
        }
      }
      if (!hasFiniteVertices) continue;
      let centerX = 0;
      let centerY = 0;
      let centerZ = 0;
      for (let i = 0; i < 4; i++) {
        const point = raw[i]!;
        centerX += point.x * 0.01;
        centerY += (point.z ?? 0) * 0.01;
        centerZ += point.y * 0.01;
      }
      const center: Vec3 = { x: centerX * 0.25, y: centerY * 0.25, z: centerZ * 0.25 };
      // 空字符串是合法的 piece uid；只有 undefined 才表示未指定起点。
      if (startUid !== undefined && face.moduleId === startUid && (startLane === undefined || face.laneIndex === startLane)) {
        startCenters.push(center);
      }
      const first = raw[0]!;
      const fourth = raw[3]!;
      const second = raw[1]!;
      const third = raw[2]!;
      const entry: Vec3 = {
        x: (first.x + fourth.x) * 0.005,
        y: ((first.z ?? 0) + (fourth.z ?? 0)) * 0.005,
        z: (first.y + fourth.y) * 0.005,
      };
      const exit: Vec3 = {
        x: (second.x + third.x) * 0.005,
        y: ((second.z ?? 0) + (third.z ?? 0)) * 0.005,
        z: (second.y + third.y) * 0.005,
      };
      if (distance2D(entry, exit) < 1e-5) continue;
      const index = nodes.push({ center, entry, exit, neighbors: [] }) - 1;
      const endPoints = [entry, exit];
      for (let endIndex = 0; endIndex < endPoints.length; endIndex++) {
        const keys = nearbyKeys(endPoints[endIndex]!);
        for (let keyIndex = 0; keyIndex < keys.length; keyIndex++) register(keys[keyIndex]!, index);
      }
    }
    // Connect faces that share an endpoint, regardless of winding direction.
    let neighborGeneration = 0;
    const neighborStamp = new Int32Array(nodes.length);
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index]!;
      const generation = ++neighborGeneration;
      const neighborIndices: number[] = [];
      const endsToCheck = [node.entry, node.exit];
      for (let endIndex = 0; endIndex < endsToCheck.length; endIndex++) {
        const keys = nearbyKeys(endsToCheck[endIndex]!);
        for (let keyIndex = 0; keyIndex < keys.length; keyIndex++) {
          const key = keys[keyIndex]!;
          const bucket = ends.get(key);
          if (!bucket) continue;
          for (let otherIndex = 0; otherIndex < bucket.length; otherIndex++) {
            const other = bucket[otherIndex]!;
            if (other !== index && neighborStamp[other] !== generation) {
              neighborStamp[other] = generation;
              neighborIndices.push(other);
            }
          }
        }
      }
      node.neighbors = neighborIndices;
    }
    return { nodes, startCenters };
  }

  static build(scene: KLVisualScene): CorridorGuide {
    const { nodes } = this.buildNodes(scene);
    if (nodes.length === 0) return new CorridorGuide([]);
    return new CorridorGuide(walk(nodes, 0));
  }

  static buildFromStartFace(scene: KLVisualScene, startUid?: string, lane?: number): CorridorGuide {
    // Lane identity is only a start-face selector. Changers physically swap
    // lanes, so restricting every waypoint to one lane cuts the guide at the
    // first changer seam and leaves the car steering into a dead end.
    const { nodes, startCenters } = this.buildNodes(scene, undefined, startUid, lane);
    if (nodes.length === 0) return new CorridorGuide([]);
    let start = 0;
    if (startCenters.length) {
      let bestDistance = Infinity;
      for (let index = 0; index < nodes.length; index++) {
        const center = nodes[index]!.center;
        let distance = Infinity;
        for (let candidateIndex = 0; candidateIndex < startCenters.length; candidateIndex++) {
          const candidate = startCenters[candidateIndex]!;
          const candidateDistance = distance2D(center, candidate);
          if (candidateDistance < distance) distance = candidateDistance;
        }
        if (distance < bestDistance) {
          bestDistance = distance;
          start = index;
        }
      }
    }
    const waypoints = walk(nodes, start);
    // 飞鼠换道器：普通引导线按共享面端点连接，够不到叠在主车道上方的两段坡道。
    // 把起跳坡、落地坡的面中心按其 x 区间插进引导线，让引导线的高度和转向
    // 在坡道上都指向高架层；断口处的腾空由 VehicleSimulation 的飞行状态机接管。
    for (const zone of findMusasabiFlightZones(scene)) {
      const spliceRamp = (path: Vec3[]): void => {
        if (path.length < 2) return;
        const from = path[0]!.x;
        const to = path.at(-1)!.x;
        const insertion = waypoints.findIndex((point) => point.x >= from);
        if (insertion < 0) return;
        let end = insertion;
        while (end < waypoints.length && waypoints[end]!.x <= to) end++;
        waypoints.splice(insertion, end - insertion, ...path);
      };
      spliceRamp(zone.launchPath);
      spliceRamp(zone.landPath);
      break;
    }
    return new CorridorGuide(waypoints);
  }

  /** Steering target a short distance ahead of the nearest corridor point. */
  targetAhead(position: Vec3, lookahead = 1.1, heading?: Vec3, carY?: number): Vec3 | null {
    if (this.waypoints.length < 2) return null;
    // lookahead 可能来自损坏的调参或调试输入；非有限值会让分段比例与
    // 外推距离变成 NaN/Infinity，把转向目标污染成不可用的坐标。
    const safeLookahead = Number.isFinite(lookahead) && lookahead > 0 ? lookahead : 1.1;
    // 位姿可能来自数值发散的物理步；非有限坐标会让所有候选距离变成 NaN、
    // 选中过期的 cursor 点并把车往错误方向带。整次调用直接放弃引导。
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) return null;
    // Score candidates by 3D distance: a multi-layer changer has upper and
    // lower roads sharing the same x/z footprint. Using only x/z let the car
    // on the upper deck latch onto a waypoint on the lower deck, steering
    // toward a target a metre below and eventually spinning the chassis.
    scorePosition.x = position.x;
    scorePosition.y = position.y;
    scorePosition.z = position.z;
    let bestIndex = this.cursor;
    let bestDistance = Infinity;
    // Search a window first, then fall back to a full scan after a reset/teleport.
    const window = 240;
    const from = Math.max(0, this.cursor - 40);
    const to = Math.min(this.waypoints.length - 1, this.cursor + window);
    for (let index = from; index <= to; index++) {
      const point = this.waypoints[index]!;
      const distance = scoreDistance(point);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    // The local window can be trapped on the wrong layer of an overlapping
    // changer: the lower waypoint is only centimetres away in x/z, but the
    // car is physically on the upper deck. A full scan also finds the upper
    // waypoint, whose height penalty makes it the correct best candidate.
    const heightMismatch = carY !== undefined && Math.abs(this.waypoints[bestIndex]!.y - carY) > 0.3;
    if (bestDistance > SEARCH_RADIUS_SQ || heightMismatch) {
      bestDistance = Infinity;
      for (let index = 0; index < this.waypoints.length; index++) {
        const distance = scoreDistance(this.waypoints[index]!);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      }
    }
    this.cursor = bestIndex;
    this.currentTargetY = this.waypoints[bestIndex]!.y;

    let traveled = 0;
    let previous = this.waypoints[bestIndex]!;
    let lastStepX = 0;
    let lastStepZ = 0;
    let hasLastStep = false;
    if (bestIndex > 0) {
      const before = this.waypoints[bestIndex - 1]!;
      const segment = distance2D(previous, before);
      if (segment > 1e-6) {
        lastStepX = (previous.x - before.x) / segment;
        lastStepZ = (previous.z - before.z) / segment;
        hasLastStep = true;
      }
    }
    for (let index = bestIndex + 1; index < this.waypoints.length; index++) {
      const point = this.waypoints[index]!;
      const segment = distance2D(point, previous);
      if (segment < 1e-6) continue;
      lastStepX = (point.x - previous.x) / segment;
      lastStepZ = (point.z - previous.z) / segment;
      hasLastStep = true;
      if (traveled + segment >= safeLookahead) {
        const ratio = Math.min(1, (safeLookahead - traveled) / segment);
        return {
          x: previous.x + (point.x - previous.x) * ratio,
          y: previous.y + (point.y - previous.y) * ratio,
          z: previous.z + (point.z - previous.z) * ratio,
        };
      }
      traveled += segment;
      previous = point;
    }
    // The nearest waypoint can be the end of the guide when the car overshoots
    // a short path (e.g. a launch ramp in a loop changer). Returning the last
    // waypoint then puts the steering target *behind* the car, so the guide
    // turns it back into the dead end and it sticks there. Extrapolate along
    // the final segment instead so the car keeps travelling forward.
    // Keep the extrapolated target on the current surface height: a launch
    // ramp's final segment points steeply upward, so a 3D extrapolation asks
    // the car to steer into the air and makes it climb instead of flying off.
    // Blend with the real heading when available so the target never points
    // back toward the dead end after an overshoot.
    const remaining = Math.max(0, safeLookahead - traveled);
    const safeHeading = heading && Number.isFinite(heading.x) && Number.isFinite(heading.y) && Number.isFinite(heading.z)
      ? heading
      : null;
    const direction = hasLastStep
      ? { x: lastStepX, y: 0, z: lastStepZ }
      : safeHeading
        ? { x: safeHeading.x, y: 0, z: safeHeading.z }
        : null;
    if (direction && Math.hypot(direction.x, direction.z) > 1e-6) {
      return {
        x: previous.x + direction.x * remaining,
        y: position.y,
        z: previous.z + direction.z * remaining,
      };
    }
    return { ...previous, y: position.y };
  }
}

function walk(nodes: FaceNode[], start: number): Vec3[] {
  const points: Vec3[] = [nodes[start]!.center];
  const visited = new Set<number>([start]);
  let current = start;
  const heading = walkHeadingScratch;
  const startExit = nodes[start]!.exit;
  const startEntry = nodes[start]!.entry;
  heading.x = startExit.x - startEntry.x;
  heading.y = startExit.y - startEntry.y;
  heading.z = startExit.z - startEntry.z;
  let headingLength = distance2D(ORIGIN, heading);
  if (headingLength < 1e-6) {
    heading.x = 1;
    heading.y = 0;
    heading.z = 0;
    headingLength = 1;
  }
  const initialScale = 1 / headingLength;
  heading.x *= initialScale;
  heading.y *= initialScale;
  heading.z *= initialScale;

  for (let step = 0; step < 4000; step++) {
    const node = nodes[current]!;
    const nodeCenter = node.center;
    const neighbors = node.neighbors;
    let next = -1;
    let bestScore = -Infinity;
    for (let candidateIndex = 0; candidateIndex < neighbors.length; candidateIndex++) {
      const candidate = neighbors[candidateIndex]!;
      if (visited.has(candidate)) continue;
      const other = nodes[candidate]!;
      const dx = other.center.x - nodeCenter.x;
      const dz = other.center.z - nodeCenter.z;
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) continue;
      const score = (dx * heading.x + dz * heading.z) / length;
      if (score > bestScore) {
        bestScore = score;
        next = candidate;
      }
    }
    if (next < 0 || bestScore < -0.2) break;
    const previous = node.center;
    const other = nodes[next]!;
    heading.x = other.center.x - previous.x;
    heading.y = other.center.y - previous.y;
    heading.z = other.center.z - previous.z;
    const stepLength = distance2D(ORIGIN, heading);
    if (stepLength > 1e-6) {
      const stepScale = 1 / stepLength;
      heading.x *= stepScale;
      heading.y *= stepScale;
      heading.z *= stepScale;
    }
    points.push(other.center);
    visited.add(next);
    current = next;
  }
  return points;
}

