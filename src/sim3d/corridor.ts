import type { KLVisualScene } from "@/jiangmen/types";
import type { Vec3 } from "./freebody-types";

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

const scale = (value: Vec3, factor: number): Vec3 => ({ x: value.x * factor, y: value.y * factor, z: value.z * factor });
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const distance2D = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const CELL = 0.02;

function midpoint(a: Vec3, b: Vec3): Vec3 {
  return scale(add(a, b), 0.5);
}

function cellKey(point: Vec3): string {
  return `${Math.round(point.x / CELL)}:${Math.round(point.z / CELL)}:${Math.round(point.y / CELL)}`;
}

function nearbyKeys(point: Vec3): string[] {
  const cx = Math.round(point.x / CELL);
  const cz = Math.round(point.z / CELL);
  const cy = Math.round(point.y / CELL);
  const keys: string[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) keys.push(`${cx + dx}:${cz + dz}:${cy + dy}`);
    }
  }
  return keys;
}

export class CorridorGuide {
  readonly waypoints: Vec3[] = [];
  private cursor = 0;

  private constructor(waypoints: Vec3[]) {
    this.waypoints = waypoints;
  }

  static build(scene: KLVisualScene): CorridorGuide {
    const nodes: FaceNode[] = [];
    const ends = new Map<string, number[]>();

    const register = (key: string, index: number): void => {
      const bucket = ends.get(key);
      if (bucket) bucket.push(index);
      else ends.set(key, [index]);
    };

    for (const face of scene.faces ?? []) {
      if (face.type !== "road" || (face.points?.length ?? 0) < 4) continue;
      const points = face.points!.slice(0, 4).map((point) => ({
        x: point.x * 0.01,
        y: (point.z ?? 0) * 0.01,
        z: point.y * 0.01,
      }));
      const center = scale(points.reduce(add, { x: 0, y: 0, z: 0 }), 0.25);
      const entry = midpoint(points[0]!, points[3]!);
      const exit = midpoint(points[1]!, points[2]!);
      if (distance2D(entry, exit) < 1e-5) continue;
      const index = nodes.push({ center, entry, exit, neighbors: [] }) - 1;
      for (const end of [entry, exit]) {
        for (const key of nearbyKeys(end)) register(key, index);
      }
    }

    // Connect faces that share an endpoint, regardless of winding direction.
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index]!;
      const candidates = new Set<number>();
      for (const end of [node.entry, node.exit]) {
        for (const key of nearbyKeys(end)) {
          for (const other of ends.get(key) ?? []) {
            if (other !== index) candidates.add(other);
          }
        }
      }
      node.neighbors = [...candidates];
    }

    if (nodes.length === 0) return new CorridorGuide([]);
    const waypoints = walk(nodes, 0);
    return new CorridorGuide(waypoints);
  }

  static buildFromStartFace(scene: KLVisualScene, startUid?: string, lane?: number): CorridorGuide {
    const nodes: FaceNode[] = [];
    const ends = new Map<string, number[]>();
    const register = (key: string, index: number): void => {
      const bucket = ends.get(key);
      if (bucket) bucket.push(index);
      else ends.set(key, [index]);
    };
    for (const face of scene.faces ?? []) {
      if (face.type !== "road" || (face.points?.length ?? 0) < 4) continue;
      if (lane !== undefined && face.laneIndex !== lane) continue;
      const points = face.points!.slice(0, 4).map((point) => ({
        x: point.x * 0.01,
        y: (point.z ?? 0) * 0.01,
        z: point.y * 0.01,
      }));
      const center = scale(points.reduce(add, { x: 0, y: 0, z: 0 }), 0.25);
      const entry = midpoint(points[0]!, points[3]!);
      const exit = midpoint(points[1]!, points[2]!);
      if (distance2D(entry, exit) < 1e-5) continue;
      const index = nodes.push({ center, entry, exit, neighbors: [] }) - 1;
      for (const end of [entry, exit]) {
        for (const key of nearbyKeys(end)) register(key, index);
      }
    }
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index]!;
      const candidates = new Set<number>();
      for (const end of [node.entry, node.exit]) {
        for (const key of nearbyKeys(end)) {
          for (const other of ends.get(key) ?? []) {
            if (other !== index) candidates.add(other);
          }
        }
      }
      node.neighbors = [...candidates];
    }
    if (nodes.length === 0) return new CorridorGuide([]);
    let start = 0;
    if (startUid) {
      let startFace = -1;
      for (let index = 0; index < (scene.faces ?? []).length; index++) {
        const face = scene.faces![index]!;
        if (face.type === "road" && face.moduleId === startUid && (lane === undefined || face.laneIndex === lane)) {
          startFace = index;
          break;
        }
      }
      const startPoint = startFace >= 0 ? nodes[startFace]?.center : undefined;
      if (startPoint) {
        let best = 0;
        let bestDistance = Infinity;
        for (let index = 0; index < nodes.length; index++) {
          const distance = distance2D(nodes[index]!.center, startPoint);
          if (distance < bestDistance) bestDistance = distance, best = index;
        }
        start = best;
      }
    }
    return new CorridorGuide(walk(nodes, start));
  }

  /** Steering target a short distance ahead of the nearest corridor point. */
  targetAhead(position: Vec3, lookahead = 1.1): Vec3 | null {
    if (this.waypoints.length < 2) return null;
    let bestIndex = this.cursor;
    let bestDistance = Infinity;
    // Search a window first, then fall back to a full scan after a reset/teleport.
    const window = 240;
    const from = Math.max(0, this.cursor - 40);
    const to = Math.min(this.waypoints.length - 1, this.cursor + window);
    for (let index = from; index <= to; index++) {
      const point = this.waypoints[index]!;
      const distance = distance2D(point, position);
      if (distance < bestDistance) bestDistance = distance, bestIndex = index;
    }
    if (bestDistance > 1.2) {
      bestDistance = Infinity;
      for (let index = 0; index < this.waypoints.length; index++) {
        const distance = distance2D(this.waypoints[index]!, position);
        if (distance < bestDistance) bestDistance = distance, bestIndex = index;
      }
    }
    this.cursor = bestIndex;

    let traveled = 0;
    let previous = this.waypoints[bestIndex]!;
    for (let index = bestIndex + 1; index < this.waypoints.length; index++) {
      const point = this.waypoints[index]!;
      const segment = distance2D(point, previous);
      if (segment < 1e-6) continue;
      if (traveled + segment >= lookahead) {
        const ratio = Math.min(1, (lookahead - traveled) / segment);
        return {
          x: previous.x + (point.x - previous.x) * ratio,
          y: previous.y + (point.y - previous.y) * ratio,
          z: previous.z + (point.z - previous.z) * ratio,
        };
      }
      traveled += segment;
      previous = point;
    }
    return previous;
  }
}

function walk(nodes: FaceNode[], start: number): Vec3[] {
  const points: Vec3[] = [nodes[start]!.center];
  const visited = new Set<number>([start]);
  let current = start;
  let heading = sub(nodes[start]!.exit, nodes[start]!.entry);
  let headingLength = distance2D({ x: 0, y: 0, z: 0 }, heading);
  if (headingLength < 1e-6) heading = { x: 1, y: 0, z: 0 }, headingLength = 1;
  heading = scale(heading, 1 / headingLength);

  for (let step = 0; step < 4000; step++) {
    const node = nodes[current]!;
    let next = -1;
    let bestScore = -Infinity;
    for (const candidate of node.neighbors) {
      if (visited.has(candidate)) continue;
      const other = nodes[candidate]!;
      const direction = sub(other.center, node.center);
      const length = distance2D({ x: 0, y: 0, z: 0 }, direction);
      if (length < 1e-6) continue;
      const score = (direction.x * heading.x + direction.z * heading.z) / length;
      if (score > bestScore) bestScore = score, next = candidate;
    }
    if (next < 0 || bestScore < -0.2) break;
    const previous = node.center;
    const other = nodes[next]!;
    heading = sub(other.center, previous);
    const headingLength = distance2D({ x: 0, y: 0, z: 0 }, heading);
    if (headingLength > 1e-6) heading = scale(heading, 1 / headingLength);
    points.push(other.center);
    visited.add(next);
    current = next;
  }
  return points;
}

