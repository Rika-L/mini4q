// 结构保持稳定；行为由对比测试约束，类型在对齐完成后收紧。
import type { KLConnection, KLCatalogDef, KLLayout, KLModuleInput, KLPoint } from "./types";

import { catalog } from "./catalog";

/**
 * 轨道几何求解的 spatial 布局分支。
 * 编辑器只使用 spatial 分支；顺序拼接分支不在移植范围内。
 * 所有常量与判定顺序保持稳定，差异由逐字段对比测试约束。
 */

const LANE_GAP = 14;
const CONNECTION_DISTANCE = 1;
const CONNECTION_DISTANCE_SQ = CONNECTION_DISTANCE * CONNECTION_DISTANCE;
const HEADING_TOLERANCE = 2;
const PORT_NAMES = ["inlet", "outlet"] as const;
type PortName = (typeof PORT_NAMES)[number];
const VERIFIED_DIMENSION_STATUSES = new Set(["verified", "approved-estimate"]);
const NO_CONNECTORS: readonly string[] = [];

interface PathPoint {
  x: number;
  y: number;
}

const degToRad = (deg: number) => (deg * Math.PI) / 180;
const distance = (a: PointLike, b: PointLike) => Math.hypot(a.x - b.x, a.y - b.y);
type PointLike = { x: number; y: number };

const rotate = (point: PointLike, deg: number): PathPoint => {
  const rad = degToRad(deg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
};

const headingDiff = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);
// 非有限角度（Infinity 等）取模后仍是 NaN，会把整块模块的坐标与包围盒污染成 NaN/±Infinity；
// 与 normalizeAngle 的口径一致，非法值回退为 0。
const normalizeRotation = (rotation: number | undefined) => {
  const value = Number(rotation);
  return Number.isFinite(value) ? ((value % 360) + 360) % 360 : 0;
};

/** 沿路径插值：把 localPath 与 elevation 合并到同一组 t 上并线性插值 */
const pathCache = new WeakMap<KLCatalogDef, { path: PathPoint[]; heights: number[] }>();

function resolvePath(def: KLCatalogDef): { path: PathPoint[]; heights: number[] } {
  const cached = pathCache.get(def);
  if (cached) return cached;

  const localPath = def.localPath;
  const cumulative = [0];
  for (let i = 1; i < localPath.length; i++) cumulative.push(cumulative[i - 1]! + distance(localPath[i - 1]!, localPath[i]!));
  const total = cumulative[cumulative.length - 1] || 1;
  const pathT = new Array<number>(cumulative.length);
  for (let index = 0; index < cumulative.length; index++) pathT[index] = cumulative[index]! / total;
  const elevation = def.elevation;
  const elevationT = new Array<number>(elevation.length);
  for (let index = 0; index < elevation.length; index++) elevationT[index] = elevation[index]!.t;
  const uniqueT = new Set<number>(pathT);
  for (let index = 0; index < elevationT.length; index++) uniqueT.add(elevationT[index]!);
  const samples = [...uniqueT].sort((a, b) => a - b);

  // 插值只用于两种固定结构：平面点 {x,y} 与高度点 {z}。直接构造字段，避免每个采样点都
  // 走 Object.keys + Object.fromEntries 的通用反射路径。
  // samples 已升序排列，两种插值共享单调游标，避免每次从索引 1 重新线性扫描。
  let pathCursor = 1;
  const interpolatePoint = (points: PathPoint[], ts: number[], at: number): PathPoint => {
    while (pathCursor < ts.length - 1 && ts[pathCursor]! < at) pathCursor++;
    const index = pathCursor;
    const ratio = (at - ts[index - 1]!) / (ts[index]! - ts[index - 1]! || 1);
    const from = points[index - 1]!;
    const to = points[index]!;
    return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
  };
  let heightCursor = 1;
  const interpolateHeight = (points: Array<{ z: number }>, ts: number[], at: number): number => {
    while (heightCursor < ts.length - 1 && ts[heightCursor]! < at) heightCursor++;
    const index = heightCursor;
    const ratio = (at - ts[index - 1]!) / (ts[index]! - ts[index - 1]! || 1);
    const from = points[index - 1]!.z;
    return from + (points[index]!.z - from) * ratio;
  };

  const result = {
    path: new Array<PathPoint>(samples.length),
    heights: new Array<number>(samples.length),
  };
  for (let i = 0; i < samples.length; i++) {
    const t = samples[i]!;
    result.path[i] = interpolatePoint(localPath as unknown as PathPoint[], pathT, t);
    result.heights[i] = interpolateHeight(elevation as unknown as Array<{ z: number }>, elevationT, t);
  }
  pathCache.set(def, result);
  return result;
}

/** 沿路径法线偏移：沿路径法线偏移一条车道边界 */
function offsetPath(path: KLPoint[], normals: Array<{ x: number; y: number }>, offset: number, startSin: number, startCos: number, endSin: number, endCos: number): KLPoint[] {
  const result: KLPoint[] = new Array(path.length);
  const last = path.length - 1;
  for (let index = 0; index <= last; index++) {
    const point = path[index]!;
    if (index === 0 || index === last) {
      const sin = index === 0 ? startSin : endSin;
      const cos = index === 0 ? startCos : endCos;
      result[index] = { x: point.x - sin * offset, y: point.y + cos * offset };
    } else {
      const normal = normals[index]!;
      result[index] = { x: point.x + normal.x * offset, y: point.y + normal.y * offset };
    }
  }
  return result;
}

const identityLaneMaps = new Map<number, number[]>();
const laneMapOf = (port: KLCatalogDef["inlet"], lanes: number) => {
  // 自定义定义的 laneMap 可能来自导入数据；非数组时按缺省恒等映射处理，
  // 避免下游 length/every 比较抛错或误判连接。
  if (Array.isArray(port?.laneMap) && port.laneMap.length === lanes) return port.laneMap;
  let identity = identityLaneMaps.get(lanes);
  if (!identity) {
    identity = Array.from({ length: lanes }, (_, index) => index);
    identityLaneMaps.set(lanes, identity);
  }
  return identity;
};

const connectorsMatch = (a: KLCatalogDef["inlet"], b: KLCatalogDef["inlet"]) =>
  a.connector === b.connector || (a.acceptsConnectors ?? NO_CONNECTORS).includes(b.connector) || (b.acceptsConnectors ?? NO_CONNECTORS).includes(a.connector);

const directionsMatch = (a: KLPoint & { heading: number }, ownPort: PortName, b: KLPoint & { heading: number }, otherPort: PortName) => {
  const expected = ownPort === otherPort ? 180 : 0;
  return Math.abs(headingDiff(a.heading, b.heading) - expected) <= HEADING_TOLERANCE;
};

const pitchesMatch = (a: KLPoint, ownPort: PortName, b: KLPoint, otherPort: PortName) =>
  Math.abs((a.pitch ?? 0) - (ownPort === otherPort ? -(b.pitch ?? 0) : b.pitch ?? 0)) < 1e-6;

const connectionDirection = (from: KLModuleInput, port: PortName): PortName =>
  from.portsReversed ? (port === "inlet" ? "outlet" : "inlet") : port;

/** 端口坐标与朝向必须有限：求解器直接用它们做变换、法线与连接判定。 */
const validPort = (port: KLCatalogDef["inlet"] | undefined): boolean =>
  Boolean(port) && typeof port === "object"
  && Number.isFinite(port.x) && Number.isFinite(port.y) && Number.isFinite(port.heading);

function boundsOf(module: KLLayout["modules"][number]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (let boundaryIndex = 0; boundaryIndex < module.boundaries.length; boundaryIndex++) {
    const boundary = module.boundaries[boundaryIndex]!;
    for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) {
      const point = boundary[pointIndex]!;
      found = true;
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
  }
  return found ? { minX, minY, maxX, maxY } : null;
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
    lanes: [] as unknown as KLLayout["lanes"],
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
  // 车道数已校验为 3/5，此时再分配，避免 NaN/负数在 new Array 处抛 RangeError。
  const lanes: KLLayout["lanes"][number][] = new Array(laneCount);
  for (let index = 0; index < laneCount; index++) {
    lanes[index] = { index, points: [], segments: [] } as unknown as KLLayout["lanes"][number];
  }
  layout.lanes = lanes as unknown as KLLayout["lanes"];
  const definitions = { ...catalog, ...(input.customDefinitions ?? {}) };

  let totalLength = 0;
  let trackLength = 0;
  let lengthUnknown = false;
  let trackLengthUnknown = false;

  for (let moduleInputIndex = 0; moduleInputIndex < input.modules.length; moduleInputIndex++) {
    const moduleInput = input.modules[moduleInputIndex]!;
    let def = definitions[moduleInput.catalogId];
    if (!def || !(def.laneCounts as number[] | undefined)?.includes(laneCount) || !Number.isFinite(moduleInput.x) || !Number.isFinite(moduleInput.y)) {
      layout.issues.push({ code: "unsupported-module", moduleIds: moduleInput.id ? [moduleInput.id] : [] });
      layout.status = "broken";
      return layout;
    }
    // 自定义定义可能来自外部导入；缺路径或高度采样会在 resolvePath 中抛错，
    // 与其他缺字段定义一样按不支持模块处理，保证求解器始终返回布局对象。
    // 数组内的顶点/高度点也可能是 null 或非对象，resolvePath 的插值会直接读 .x/.z；
    // 逐项校验，任一损坏都按不支持模块降级。
    const localPathValid = Array.isArray(def.localPath) && def.localPath.length >= 2
      && def.localPath.every((point) => point && typeof point === "object"
        && Number.isFinite(point.x) && Number.isFinite(point.y));
    const elevationValid = Array.isArray(def.elevation) && def.elevation.length >= 2
      && def.elevation.every((point) => point && typeof point === "object"
        && Number.isFinite(point.t) && Number.isFinite(point.z));
    if (!localPathValid || !elevationValid || !validPort(def.inlet) || !validPort(def.outlet)) {
      layout.issues.push({ code: "unsupported-module", moduleIds: moduleInput.id ? [moduleInput.id] : [] });
      layout.status = "broken";
      return layout;
    }
    if (moduleInput.mirrored) {
      const mirroredPath = new Array<PointLike>(def.localPath.length);
      for (let index = 0; index < def.localPath.length; index++) {
        const point = def.localPath[index]!;
        mirroredPath[index] = { ...point, y: -point.y };
      }
      def = {
        ...def,
        localPath: mirroredPath,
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
    // 模块高度来自布局数据；非有限 z 会让所有采样点/墙面高度污染成 NaN/Infinity。
    const baseZ = Number.isFinite(moduleInput.z) ? Number(moduleInput.z) : 0;
    const localHeights = new Array<number>(heights.length);
    for (let index = 0; index < heights.length; index++) {
      localHeights[index] = heights[index]! - heights[0]! + baseZ;
    }
    const centerline = new Array<KLLayout["modules"][number]["centerline"][number]>(path.length);
    for (let index = 0; index < path.length; index++) {
      centerline[index] = { ...transform(path[index]!), z: localHeights[index]! };
    }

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
      z: localHeights[localHeights.length - 1]!,
      pitch: def.outlet.pitch ?? 0,
      heading: rotation + def.outlet.heading,
      connector: def.outlet.connector,
      acceptsConnectors: def.outlet.acceptsConnectors,
      laneMap: laneMapOf(def.outlet, laneCount),
    };
    const startSin = Math.sin(degToRad(inlet.heading));
    const startCos = Math.cos(degToRad(inlet.heading));
    const endSin = Math.sin(degToRad(outlet.heading));
    const endCos = Math.cos(degToRad(outlet.heading));
    const centerlineNormals: Array<{ x: number; y: number }> = new Array(centerline.length);
    for (let index = 0; index < centerline.length; index++) {
      if (index === 0 || index === centerline.length - 1) {
        centerlineNormals[index] = { x: 0, y: 0 };
        continue;
      }
      const previous = centerline[index - 1]!;
      const next = centerline[index + 1]!;
      const dx = next.x - previous.x;
      const dy = next.y - previous.y;
      const length = Math.hypot(dx, dy) || 1;
      centerlineNormals[index] = { x: -dy / length, y: dx / length };
    }
    const boundaries: KLPoint[][] = new Array(laneCount + 1);
    for (let index = 0; index <= laneCount; index++) {
      boundaries[index] = offsetPath(centerline, centerlineNormals, (index - laneCount / 2) * LANE_GAP, startSin, startCos, endSin, endCos);
    }
    const piece = {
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
    layout.modules.push(piece);

    for (let laneIndex = 0; laneIndex < laneCount; laneIndex++) {
      const points = offsetPath(centerline, centerlineNormals, (laneIndex - (laneCount - 1) / 2) * LANE_GAP, startSin, startCos, endSin, endCos);
      layout.lanes[laneIndex]!.segments.push(points);
      const lanePoints = layout.lanes[laneIndex]!.points;
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) lanePoints.push(points[pointIndex]!);
      const physical = def.physical as { wallHeightMm?: number; unitsPerMm?: number } | undefined;
      const wallHeight = (physical?.wallHeightMm ?? 0) * (physical?.unitsPerMm ?? 0);
      const leftPoints = boundaries[laneIndex]!;
      const rightPoints = boundaries[laneIndex + 1]!;
      const left: KLPoint[] = new Array(leftPoints.length);
      const right: KLPoint[] = new Array(rightPoints.length);
      for (let pointIndex = 0; pointIndex < leftPoints.length; pointIndex++) {
        left[pointIndex] = { ...leftPoints[pointIndex]!, z: localHeights[pointIndex]! };
        right[pointIndex] = { ...rightPoints[pointIndex]!, z: localHeights[pointIndex]! };
      }
      layout.meshes.push({
        moduleId: moduleInput.id,
        laneIndex,
        wallHeight: Number.isFinite(wallHeight) && wallHeight > 0 ? wallHeight : 9,
        points,
        left,
        right,
      });
    }

    if (def.databaseShape && def.databaseShape.kind !== "single-side-jump") {
      const shapePoint = (point: KLPoint) => {
        const local = moduleInput.mirrored ? { x: point.x, y: -(point.y ?? 0) } : point;
        return { ...transform(local), z: (point.z ?? 0) + baseZ };
      };
      const shapeLanes = def.databaseShape.lanes;
      const lanes = new Array<{ left: KLPoint[]; right: KLPoint[] }>(shapeLanes.length);
      const boundaries = new Array<KLPoint[]>(shapeLanes.length + 1);
      const replacementMeshes = new Array<KLLayout["meshes"][number]>(shapeLanes.length);
      for (let laneIndex = 0; laneIndex < shapeLanes.length; laneIndex++) {
        const lane = shapeLanes[laneIndex]!;
        const left = new Array<KLPoint>(lane.left.length);
        const right = new Array<KLPoint>(lane.right.length);
        for (let pointIndex = 0; pointIndex < lane.left.length; pointIndex++) {
          left[pointIndex] = shapePoint(lane.left[pointIndex]!);
        }
        for (let pointIndex = 0; pointIndex < lane.right.length; pointIndex++) {
          right[pointIndex] = shapePoint(lane.right[pointIndex]!);
        }
        lanes[laneIndex] = { left, right };
        boundaries[laneIndex + 1] = right;
        const midpoints = new Array<KLPoint>(left.length);
        for (let pointIndex = 0; pointIndex < left.length; pointIndex++) {
          const leftPoint = left[pointIndex]!;
          const rightPoint = right[pointIndex]!;
          midpoints[pointIndex] = {
            x: (leftPoint.x + rightPoint.x) / 2,
            y: (leftPoint.y + rightPoint.y) / 2,
            z: ((leftPoint.z ?? 0) + (rightPoint.z ?? 0)) / 2,
          };
        }
        replacementMeshes[laneIndex] = {
          moduleId: moduleInput.id,
          laneIndex,
          wallHeight: 50 * (def.physical?.unitsPerMm ?? 1),
          points: midpoints,
          left,
          right,
        } as KLLayout["meshes"][number];
      }
      boundaries[0] = lanes[0]!.left;
      piece.boundaries = boundaries;
      layout.meshes.splice(layout.meshes.length - laneCount, laneCount, ...replacementMeshes);
    }
    piece.aabb = boundsOf(piece) as KLLayout["modules"][number]["aabb"];

    if (VERIFIED_DIMENSION_STATUSES.has(String(def.dimensionsStatus ?? "")) && Number.isFinite(def.lengthMm) && def.lengthMm > 0) totalLength += def.lengthMm;
    else lengthUnknown = true;
    if (Number.isFinite(def.trackLengthMm) && def.trackLengthMm > 0) trackLength += def.trackLengthMm;
    else trackLengthUnknown = true;
  }

  layout.totalLengthMm = lengthUnknown ? null : totalLength;
  layout.totalTrackLengthMm = trackLengthUnknown ? null : trackLength;
  layout.dimensionsStatus = lengthUnknown ? "pending-verification" : "verified";

  const candidates: Array<{ from: string; fromPort: PortName; to: string; toPort: PortName; separation: number; reason: string | null }> = [];
  for (let i = 0; i < layout.modules.length; i++) {
    for (let j = i + 1; j < layout.modules.length; j++) {
      const a = layout.modules[i]!;
      const b = layout.modules[j]!;
      if (a.detachedFromModuleId === b.id || b.detachedFromModuleId === a.id) {
        if (laneCount === 5 && (a.databaseShape?.kind === "cliff" || b.databaseShape?.kind === "cliff")) {
          const [upper, lower] = b.detachedFromModuleId === a.id ? [a, b] : [b, a];
          for (let ownIndex = 0; ownIndex < PORT_NAMES.length; ownIndex++) {
            const ownPort = PORT_NAMES[ownIndex]!;
            for (let otherIndex = 0; otherIndex < PORT_NAMES.length; otherIndex++) {
              const otherPort = PORT_NAMES[otherIndex]!;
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
      for (let ownIndex = 0; ownIndex < PORT_NAMES.length; ownIndex++) {
        const ownPort = PORT_NAMES[ownIndex]!;
        for (let otherIndex = 0; otherIndex < PORT_NAMES.length; otherIndex++) {
          const otherPort = PORT_NAMES[otherIndex]!;
          const portA = a[ownPort];
          const portB = b[otherPort];
          // 连接判定只关心是否超过阈值：先用平方距离做廉价预筛选，绝大多数远处端口
          // 只需两次乘法与一次比较，避免每对模块四次 Math.hypot（96 块赛道约 1.8 万次）。
          // 只有落进阈值的候选才开方得到 separation 供排序使用，判定结果保持不变。
          const deltaX = portA.x - portB.x;
          const deltaY = portA.y - portB.y;
          const separationSq = deltaX * deltaX + deltaY * deltaY;
          if (separationSq > CONNECTION_DISTANCE_SQ) continue;
          const separation = Math.sqrt(separationSq);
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
  const moduleById = new Map<string, KLLayout["modules"][number]>();
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const module = layout.modules[moduleIndex]!;
    moduleById.set(module.id, module);
  }
  const occupied = new Set<string>();
  for (let dropIndex = 0; dropIndex < layout.dropConnections.length; dropIndex++) {
    const raw = layout.dropConnections[dropIndex]!;
    const drop = raw as KLConnection;
    occupied.add(`${drop.from}:${drop.fromPort}`);
    occupied.add(`${drop.to}:${drop.toPort}`);
  }
  for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
    const candidate = candidates[candidateIndex]!;
    const a = moduleById.get(candidate.from)!;
    const b = moduleById.get(candidate.to)!;
    const alreadyOccupied = occupied.has(`${candidate.from}:${candidate.fromPort}`) || occupied.has(`${candidate.to}:${candidate.toPort}`);
    const issue = candidate.reason || (alreadyOccupied ? "port-occupied" : null);
    const fromRole = connectionDirection(a as unknown as KLModuleInput, candidate.fromPort);
    const toRole = connectionDirection(b as unknown as KLModuleInput, candidate.toPort);
    const connection: KLConnection = {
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
    layout.connections.push(connection);
    if (issue) {
      layout.issues.push({ code: issue, moduleIds: [candidate.from, candidate.to], connectionIndex: layout.connections.length - 1 } as KLLayout["issues"][number]);
    } else {
      occupied.add(`${candidate.from}:${candidate.fromPort}`);
      occupied.add(`${candidate.to}:${candidate.toPort}`);
    }
  }

  let connectedCount = 0;
  let broken = false;
  for (let connectionIndex = 0; connectionIndex < layout.connections.length; connectionIndex++) {
    const connection = layout.connections[connectionIndex]!;
    if (connection.connected) connectedCount++;
    else broken = true;
  }
  if (!broken) {
    for (let issueIndex = 0; issueIndex < layout.issues.length; issueIndex++) {
      const issue = layout.issues[issueIndex]!;
      if (issue.code === "legacy-calibration-required") {
        broken = true;
        break;
      }
    }
  }
  let closed = connectedCount === layout.modules.length;
  if (closed) {
    for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
      const module = layout.modules[moduleIndex]!;
      if (!occupied.has(`${module.id}:inlet`) || !occupied.has(`${module.id}:outlet`)) {
        closed = false;
        break;
      }
    }
  }
  layout.status = broken ? "broken" : closed ? "closed" : "open";
  return layout;
}

const laneMapsMatch = (a: KLCatalogDef["inlet"], b: KLCatalogDef["inlet"], laneCount: number) => {
  const left = laneMapOf(a, laneCount);
  const right = laneMapOf(b, laneCount);
  return left.length === right.length && left.every((value, index) => value === right[index]);
};
const heightsMatch = (a: KLPoint, b: KLPoint) => Math.abs((a.z ?? 0) - (b.z ?? 0)) < 1e-6;
