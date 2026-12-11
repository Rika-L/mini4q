// 结构保持稳定；行为由对比测试约束，类型在对齐完成后收紧。
import type { KLConnection, KLCatalogDef, KLModule, KLLayout, KLModuleInput, KLPoint } from "./types";

type Any = any;
import { catalog } from "./catalog";

/**
 * 轨道几何求解的 spatial 布局分支。
 * 编辑器只使用 spatial 分支；顺序拼接分支不在移植范围内。
 * 所有常量与判定顺序保持稳定，差异由逐字段对比测试约束。
 */

const LANE_GAP = 14;
const CONNECTION_DISTANCE = 1;
const HEADING_TOLERANCE = 2;
const PORT_NAMES = ["inlet", "outlet"] as const;
type PortName = (typeof PORT_NAMES)[number];

interface PathPoint {
  x: number;
  y: number;
}

const degToRad = (deg: number) => (deg * Math.PI) / 180;
const distance = (a: PointLike, b: PointLike) => Math.hypot(a.x - b.x, a.y - b.y);
type PointLike = { x: number; y: number };

const rotate = (point: PointLike, deg: number): PathPoint => {
  const rad = degToRad(deg);
  return { x: point.x * Math.cos(rad) - point.y * Math.sin(rad), y: point.x * Math.sin(rad) + point.y * Math.cos(rad) };
};

const headingDiff = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);
const normalizeRotation = (rotation: number | undefined) => (((Number(rotation) || 0) % 360) + 360) % 360;

/** 沿路径插值：把 localPath 与 elevation 合并到同一组 t 上并线性插值 */
const pathCache = new WeakMap<KLCatalogDef, { path: PathPoint[]; heights: number[] }>();

function resolvePath(def: KLCatalogDef): { path: PathPoint[]; heights: number[] } {
  const cached = pathCache.get(def);
  if (cached) return cached;

  const localPath = def.localPath;
  const cumulative = [0];
  for (let i = 1; i < localPath.length; i++) cumulative.push(cumulative[i - 1]! + distance(localPath[i - 1]!, localPath[i]!));
  const total = cumulative.at(-1) || 1;
  const pathT = cumulative.map((value) => value / total);
  const elevation = def.elevation;
  const elevationT = elevation.map((item) => item.t);
  const samples = [...new Set([...pathT, ...elevationT])].sort((a, b) => a - b);

  // 插值只用于两种固定结构：平面点 {x,y} 与高度点 {z}。直接构造字段，避免每个采样点都
  // 走 Object.keys + Object.fromEntries 的通用反射路径。
  const interpolatePoint = (points: PathPoint[], ts: number[], at: number): PathPoint => {
    let index = 1;
    while (index < ts.length - 1 && ts[index]! < at) index++;
    const ratio = (at - ts[index - 1]!) / (ts[index]! - ts[index - 1]! || 1);
    const from = points[index - 1]!;
    const to = points[index]!;
    return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
  };
  const interpolateHeight = (points: Array<{ z: number }>, ts: number[], at: number): number => {
    let index = 1;
    while (index < ts.length - 1 && ts[index]! < at) index++;
    const ratio = (at - ts[index - 1]!) / (ts[index]! - ts[index - 1]! || 1);
    const from = points[index - 1]!.z;
    return from + (points[index]!.z - from) * ratio;
  };

  const result = {
    path: samples.map((t) => interpolatePoint(localPath as unknown as PathPoint[], pathT, t)),
    heights: samples.map((t) => interpolateHeight(elevation as unknown as Array<{ z: number }>, elevationT, t)),
  };
  pathCache.set(def, result);
  return result;
}

/** 沿路径法线偏移：沿路径法线偏移一条车道边界 */
function offsetPath(path: KLPoint[], offset: number, startHeading: number, endHeading: number): KLPoint[] {
  return path.map((point, index) => {
    if (index === 0 || index === path.length - 1) {
      const angle = degToRad(index === 0 ? startHeading : endHeading);
      return { x: point.x - Math.sin(angle) * offset, y: point.y + Math.cos(angle) * offset };
    }
    const previous = path[Math.max(0, index - 1)]!;
    const next = path[Math.min(path.length - 1, index + 1)]!;
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: point.x - (dy / length) * offset, y: point.y + (dx / length) * offset };
  });
}

const laneMapOf = (port: KLCatalogDef["inlet"], lanes: number) => port.laneMap ?? Array.from({ length: lanes }, (_, index) => index);

const connectorsMatch = (a: KLCatalogDef["inlet"], b: KLCatalogDef["inlet"]) =>
  a.connector === b.connector || (a.acceptsConnectors ?? []).includes(b.connector) || (b.acceptsConnectors ?? []).includes(a.connector);

const directionsMatch = (a: KLPoint & { heading: number }, ownPort: PortName, b: KLPoint & { heading: number }, otherPort: PortName) => {
  const expected = ownPort === otherPort ? 180 : 0;
  return Math.abs(headingDiff(a.heading, b.heading) - expected) <= HEADING_TOLERANCE;
};

const pitchesMatch = (a: KLPoint, ownPort: PortName, b: KLPoint, otherPort: PortName) =>
  Math.abs((a.pitch ?? 0) - (ownPort === otherPort ? -(b.pitch ?? 0) : b.pitch ?? 0)) < 1e-6;

const connectionDirection = (from: KLModuleInput, port: PortName): PortName =>
  from.portsReversed ? (port === "inlet" ? "outlet" : "inlet") : port;

function connectionOrder(a: KLLayout["modules"][number], ownPort: PortName, b: KLLayout["modules"][number], otherPort: PortName) {
  if (ownPort === "outlet" && otherPort === "inlet") {
    return { from: a.id, fromPort: ownPort, to: b.id, toPort: otherPort };
  }
  if (ownPort === "inlet" && otherPort === "outlet") {
    return { from: b.id, fromPort: otherPort, to: a.id, toPort: ownPort };
  }
  // 同侧端口按模块顺序归一，避免同一条连接生成两条记录
  return { from: a.id, fromPort: ownPort, to: b.id, toPort: otherPort };
}

function boundsOf(module: KLLayout["modules"][number]) {
  const points = module.boundaries.flat();
  if (!points.length) return null;
  return points.reduce(
    (acc, point) => ({
      minX: Math.min(acc.minX, point.x),
      minY: Math.min(acc.minY, point.y),
      maxX: Math.max(acc.maxX, point.x),
      maxY: Math.max(acc.maxY, point.y),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

/** spatial 模式下的轨道布局求解 */
export function solveTrackLayoutTS(
  input: { laneCount: number; layoutMode?: string; modules: KLModuleInput[]; customDefinitions?: Record<string, KLCatalogDef> },
): KLLayout {
  const laneCount = Number(input.laneCount);
  const layout = {
    status: "open",
    modules: [],
    connections: [],
    lanes: Array.from({ length: laneCount }, (_, index) => ({ index, points: [], segments: [] })) as unknown as KLLayout["lanes"],
    meshes: [],
    unmodeledElevation: [],
    totalLengthMm: null,
    totalTrackLengthMm: null,
    dimensionsStatus: "pending-verification",
    issues: [],
    dropConnections: [],
    nearGaps: [],
  } as unknown as KLLayout;
  if (![3, 5].includes(laneCount) || !Array.isArray(input.modules)) {
    layout.issues.push({ code: "invalid-draft", moduleIds: [] });
    layout.status = "broken";
    return layout;
  }
  const definitions = { ...catalog, ...(input.customDefinitions ?? {}) };

  let totalLength = 0;
  let trackLength = 0;
  let lengthUnknown = false;
  let trackLengthUnknown = false;

  for (const moduleInput of input.modules) {
    let def = definitions[moduleInput.catalogId];
    if (!def || !(def.laneCounts as number[] | undefined)?.includes(laneCount) || !Number.isFinite(moduleInput.x) || !Number.isFinite(moduleInput.y)) {
      layout.issues.push({ code: "unsupported-module", moduleIds: moduleInput.id ? [moduleInput.id] : [] });
      layout.status = "broken";
      return layout;
    }
    if (moduleInput.mirrored) {
      def = {
        ...def,
        localPath: def.localPath.map((point) => ({ ...point, y: -point.y })),
        inlet: { ...def.inlet, y: -(def.inlet.y ?? 0), heading: -def.inlet.heading },
        outlet: { ...def.outlet, y: -(def.outlet.y ?? 0), heading: -def.outlet.heading },
      };
    }

    const rotation = normalizeRotation(moduleInput.rotation);
    const transform = (point: PointLike) => {
      const rotated = rotate(point, rotation);
      return { x: rotated.x + moduleInput.x, y: rotated.y + moduleInput.y };
    };
    const { path, heights } = resolvePath(def);
    const baseZ = Number(moduleInput.z) || 0;
    const localHeights = heights.map((height) => height - heights[0]! + baseZ);
    const centerline = path.map((point, index) => ({ ...transform(point), z: localHeights[index]! }));

    const inletAt = transform(def.inlet);
    const outletAt = transform(def.outlet);
    const inlet = {
      ...inletAt,
      z: localHeights[0]!,
      pitch: def.inlet.pitch ?? 0,
      heading: rotation + def.inlet.heading,
      connector: def.inlet.connector,
      acceptsConnectors: def.inlet.acceptsConnectors,
      laneMap: laneMapOf(def.inlet, laneCount),
    };
    const outlet = {
      ...outletAt,
      z: localHeights.at(-1)!,
      pitch: def.outlet.pitch ?? 0,
      heading: rotation + def.outlet.heading,
      connector: def.outlet.connector,
      acceptsConnectors: def.outlet.acceptsConnectors,
      laneMap: laneMapOf(def.outlet, laneCount),
    };
    const boundaries = Array.from({ length: laneCount + 1 }, (_, index) =>
      offsetPath(centerline, (index - laneCount / 2) * LANE_GAP, inlet.heading, outlet.heading),
    );
    const module = {
      id: moduleInput.id,
      catalogId: moduleInput.catalogId,
      family: def.family,
      mirrored: Boolean(moduleInput.mirrored),
      portsReversed: Boolean(moduleInput.portsReversed),
      detachedFromModuleId: moduleInput.detachedFromModuleId ?? "",
      pose: { x: moduleInput.x, y: moduleInput.y, angle: rotation },
      centerline,
      boundaries,
      inlet,
      outlet,
      lengthMm: def.lengthMm,
      trackLengthMm: def.trackLengthMm,
      databaseShape: def.databaseShape,
    } as KLLayout["modules"][number];
    layout.modules.push(module);

    for (let laneIndex = 0; laneIndex < laneCount; laneIndex++) {
      const points = offsetPath(centerline, (laneIndex - (laneCount - 1) / 2) * LANE_GAP, inlet.heading, outlet.heading);
      layout.lanes[laneIndex]!.segments.push(points);
      layout.lanes[laneIndex]!.points.push(...points);
      const physical = def.physical as { wallHeightMm?: number; unitsPerMm?: number } | undefined;
      const wallHeight = (physical?.wallHeightMm ?? 0) * (physical?.unitsPerMm ?? 0);
      layout.meshes.push({
        moduleId: moduleInput.id,
        laneIndex,
        wallHeight: Number.isFinite(wallHeight) && wallHeight > 0 ? wallHeight : 9,
        points,
        left: boundaries[laneIndex]!.map((point, index) => ({ ...point, z: localHeights[index]! })),
        right: boundaries[laneIndex + 1]!.map((point, index) => ({ ...point, z: localHeights[index]! })),
      });
    }

    if (def.databaseShape && def.databaseShape.kind !== "single-side-jump") {
      const shapePoint = (point: KLPoint) => {
        const local = moduleInput.mirrored ? { x: point.x, y: -(point.y ?? 0) } : point;
        return { ...transform(local), z: (point.z ?? 0) + baseZ };
      };
      const lanes = def.databaseShape.lanes.map((lane) => ({ left: lane.left.map(shapePoint), right: lane.right.map(shapePoint) }));
      module.boundaries = [lanes[0]!.left, ...lanes.map((lane) => lane.right)];
      layout.meshes.splice(
        layout.meshes.length - laneCount,
        laneCount,
        ...lanes.map((lane, index) => ({
          moduleId: moduleInput.id,
          laneIndex: index,
          wallHeight: 50 * (def.physical?.unitsPerMm ?? 1),
          points: lane.left.map((point, pointIndex) => ({
            x: (point.x + lane.right[pointIndex]!.x) / 2,
            y: (point.y + lane.right[pointIndex]!.y) / 2,
            z: (point.z + lane.right[pointIndex]!.z) / 2,
          })),
          left: lane.left,
          right: lane.right,
        })),
      );
    }
    module.aabb = boundsOf(module) as KLLayout["modules"][number]["aabb"];

    if (["verified", "approved-estimate"].includes(String(def.dimensionsStatus ?? "")) && Number.isFinite(def.lengthMm) && def.lengthMm > 0) totalLength += def.lengthMm;
    else lengthUnknown = true;
    if (Number.isFinite(def.trackLengthMm) && def.trackLengthMm > 0) trackLength += def.trackLengthMm;
    else trackLengthUnknown = true;
  }

  layout.totalLengthMm = lengthUnknown ? null : totalLength;
  layout.totalTrackLengthMm = trackLengthUnknown ? null : trackLength;
  layout.dimensionsStatus = lengthUnknown ? "pending-verification" : "verified";

  const candidates: Any[] = [];
  for (let i = 0; i < layout.modules.length; i++) {
    for (let j = i + 1; j < layout.modules.length; j++) {
      const a = layout.modules[i]!;
      const b = layout.modules[j]!;
      if (a.detachedFromModuleId === b.id || b.detachedFromModuleId === a.id) {
        if (laneCount === 5 && [a, b].some((module) => module.databaseShape?.kind === "cliff")) {
          const [upper, lower] = b.detachedFromModuleId === a.id ? [a, b] : [b, a];
          for (const ownPort of PORT_NAMES) {
            for (const otherPort of PORT_NAMES) {
              if (distance(upper[ownPort], lower[otherPort]) >= 0.001) continue;
              if (!directionsMatch(upper[ownPort], ownPort, lower[otherPort], otherPort)) continue;
              layout.dropConnections.push({
                from: upper.id,
                to: lower.id,
                fromPort: ownPort,
                toPort: otherPort,
                fromRole: connectionDirection(upper as unknown as KLModuleInput, ownPort),
                toRole: connectionDirection(lower as unknown as KLModuleInput, otherPort),
              });
            }
          }
        }
        continue;
      }
      for (const ownPort of PORT_NAMES) {
        for (const otherPort of PORT_NAMES) {
          const portA = a[ownPort];
          const portB = b[otherPort];
          const separation = distance(portA, portB);
          if (separation > CONNECTION_DISTANCE) continue;
          if (ownPort === otherPort && Math.abs((portA.z ?? 0) - (portB.z ?? 0)) >= 1e-6) continue;
          let reason: string | null = null;
          if (!directionsMatch(portA, ownPort, portB, otherPort)) reason = "direction-mismatch";
          else if (!connectorsMatch(portA, portB)) reason = "connector-mismatch";
          else if (!laneMapsMatch(portA, portB, laneCount)) reason = "lane-map-mismatch";
          else if (!heightsMatch(portA, portB)) reason = "height-mismatch";
          else if (!pitchesMatch(portA, ownPort, portB, otherPort)) reason = "pitch-mismatch";
          candidates.push({
            from: a.id,
            fromPort: ownPort,
            to: b.id,
            toPort: otherPort,
            separation,
            reason,
          });
        }
      }
    }
  }

  candidates.sort((a, b) => a.separation - b.separation);
  const moduleById = new Map(layout.modules.map((module) => [module.id, module]));
  const occupied = new Set(
    layout.dropConnections.flatMap((connection: Any) => [`${connection.from}:${connection.fromPort}`, `${connection.to}:${connection.toPort}`]),
  );
  for (const candidate of candidates) {
    const a = moduleById.get(candidate.from)!;
    const b = moduleById.get(candidate.to)!;
    const alreadyOccupied = occupied.has(`${candidate.from}:${candidate.fromPort}`) || occupied.has(`${candidate.to}:${candidate.toPort}`);
    const issue = candidate.reason || (alreadyOccupied ? "port-occupied" : null);
    const fromRole = connectionDirection(a as unknown as KLModuleInput, candidate.fromPort);
    const toRole = connectionDirection(b as unknown as KLModuleInput, candidate.toPort);
    const connection: Any = {
      from: candidate.from,
      to: candidate.to,
      fromPort: candidate.fromPort,
      toPort: candidate.toPort,
      ...(fromRole !== candidate.fromPort ? { fromRole } : {}),
      ...(toRole !== candidate.toPort ? { toRole } : {}),
      connected: !issue,
      connectionIndex: layout.connections.length,
      outlet: { x: (a[candidate.fromPort] as KLPoint).x, y: (a[candidate.fromPort] as KLPoint).y },
      inlet: { x: (b[candidate.toPort] as KLPoint).x, y: (b[candidate.toPort] as KLPoint).y },
    };
    layout.connections.push(connection as KLConnection);
    if (issue) {
      layout.issues.push({ code: issue, moduleIds: [candidate.from, candidate.to], connectionIndex: layout.connections.length - 1 } as KLLayout["issues"][number]);
    } else {
      occupied.add(`${candidate.from}:${candidate.fromPort}`);
      occupied.add(`${candidate.to}:${candidate.toPort}`);
    }
  }

  const connected = layout.connections.filter((connection) => connection.connected);
  const closed =
    connected.length === layout.modules.length &&
    layout.modules.every(
      (module) => occupied.has(`${module.id}:inlet`) && occupied.has(`${module.id}:outlet`),
    );
  const broken = layout.connections.some((connection) => !connection.connected) || layout.issues.some((issue) => issue.code === "legacy-calibration-required");
  layout.status = broken ? "broken" : closed ? "closed" : "open";
  return layout;
}

const laneMapsMatch = (a: KLCatalogDef["inlet"], b: KLCatalogDef["inlet"], laneCount: number) => {
  const left = laneMapOf(a, laneCount);
  const right = laneMapOf(b, laneCount);
  return left.length === right.length && left.every((value, index) => value === right[index]);
};
const heightsMatch = (a: KLPoint, b: KLPoint) => Math.abs((a.z ?? 0) - (b.z ?? 0)) < 1e-6;
