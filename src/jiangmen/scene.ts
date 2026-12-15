/**
 * buildTrackVisualScene 的轨道场景构建实现。
 * 依次生成路面、墙面、底座、护栏、接缝、端盖、路印与标注；
 * 高度色通过显式 projectHeightColor 参数注入，不再修改生成文件。
 */
import type { KLLayout, KLVisualScene } from "./types";
import { catalog } from "./catalog";
import { mix, surfaceColor, type SurfaceShape } from "./colors";
import { roadPrintLabelsFor, roadPrintFaces } from "./road-print";
import {
  angleFamilyFromCatalogId,
  angleSlopeCatalogId,
  isAngleBankCatalogId,
  isAngleCurveCatalogId,
  isAngleSlopeCatalogId,
} from "./runtime";
import {
  difficultyLabelText,
  findCrossingZones,
  findVisuallyJoinedCliffPorts,
  prepareVisualLayout,
} from "./visual-layout";

const MM_TO_UNITS = 0.12;

type Point = any;
type Mesh = any;
type Module = any;
type Face = any;
type Line = any;
const LOOP_LIKE_SHAPE_KINDS = new Set(["crossover", "rainbow", "loop"]);
const CROSSOVER_RAINBOW_SHAPE_KINDS = new Set(["crossover", "rainbow"]);
const SUPPORT_RATIOS = [0.22, 0.78] as const;
const PORT_NAMES = ["inlet", "outlet"] as const;
/** 每条网格的两侧边只在单次遍历内使用，跨网格复用避免逐条分配数组。 */
const sidePairScratch: Point[][] = [];
const cliffRailSidesScratch: Point[][] = [];
const noWallEnds: Array<{ face: Face; bottom: Point; top: Point; topIndex: number }> = [];
const emptyFaceGroups = new Map<string, Face[]>();
const wallEndsScratch = new Map<string, Array<{ face: Face; bottom: Point; top: Point; topIndex: number }>>();
/** 边端点索引表固定，跨面复用避免每次配对分配小数组。 */
const EDGE_PAIRS_UNDERSIDE_INLET = [[0, 1], [3, 2]] as const;
const EDGE_PAIRS_UNDERSIDE_OUTLET = [[3, 2], [0, 1]] as const;
const EDGE_PAIRS_SHORTEN_INLET = [[0, 1], [3, 2]] as const;
const EDGE_PAIRS_SHORTEN_OUTLET = [[1, 0], [2, 3]] as const;
const EDGE_PAIRS_INLET = [[0, 3], [1, 2]] as const;
const EDGE_PAIRS_OUTLET = [[1, 2], [0, 3]] as const;

const clone = (point: Point) => ({ ...point });
const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: (a.z + b.z) / 2,
});
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const distanceSq = (a: Point, b: Point) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z || 0) - (b.z || 0);
  return dx * dx + dy * dy + dz * dz;
};
const rotateAxis = (point: Point, frame: Point): Point => {
  const axis = frame.axis;
  const dot = point.x * axis.x + point.y * axis.y + point.z * axis.z;
  const rotatedX = axis.y * point.z - axis.z * point.y;
  const rotatedY = axis.z * point.x - axis.x * point.z;
  const rotatedZ = axis.x * point.y - axis.y * point.x;
  const inverseCos = 1 - frame.cosine;

  return {
    x: point.x * frame.cosine + rotatedX * frame.sine + axis.x * dot * inverseCos,
    y: point.y * frame.cosine + rotatedY * frame.sine + axis.y * dot * inverseCos,
    z: point.z * frame.cosine + rotatedZ * frame.sine + axis.z * dot * inverseCos,
  };
};
/** 生成去重后的采样索引：0、切割范围、末点各保留一次。 */
const buildCutIndices = (cutStart: number, cutEnd: number, lastIndex: number): number[] => {
  const indices: number[] = [];
  if (cutStart > 0) indices.push(0);
  for (let index = cutStart; index <= cutEnd; index++) {
    indices.push(index);
  }
  if (cutEnd < lastIndex) indices.push(lastIndex);
  return indices;
};

/** strokeEdges/undersideEdges 只有 inlet/outlet 两个布尔量的 4 种组合，全局共享只读数组避免每面分配。 */
const STROKE_EDGES = [
  [true, false, true, false],
  [true, true, true, false],
  [true, false, true, true],
  [true, true, true, true],
] as const;
const UNDERSIDE_EDGES = [
  [false, true, false, true],
  [false, true, true, true],
  [true, true, false, true],
  [true, true, true, true],
] as const;
const edgesIndex = (inletEdge: boolean, outletEdge: boolean) => (inletEdge ? 2 : 0) + (outletEdge ? 1 : 0);

export interface SceneOptions {
  /** 世界高度注入（与 projectHeightColor 一致） */
  projectHeightColor?: (worldZMm: number, shape: SurfaceShape, localZMm: number, t: number) => string;
}

/** 连续同类弯道标注：连续同类弯道只保留一节标注 */
export function difficultyLabelModules(layout: any, defs: Record<string, any> = catalog) {
  const candidates: Module[] = [];
  const byId = new Map<string, Module>();
  const adjacency = new Map<string, string[]>();
  // 场景模块与连接可能来自损坏的导入数据；非数组按空处理，空项直接跳过。
  const modules = (Array.isArray(layout.modules) ? layout.modules : []) as Module[];
  for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
    const module = modules[moduleIndex]!;
    if (!module || typeof module !== "object") continue;
    const def = defs[module.catalogId];
    if (def?.category !== "难点" || !def.label) continue;
    candidates.push(module);
    byId.set(module.id, module);
    adjacency.set(module.id, []);
  }
  const connections = Array.isArray(layout.connections) ? layout.connections : [];
  for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
    const connection = connections[connectionIndex]!;
    if (!connection || typeof connection !== "object" || !connection.connected) continue;
    const first = byId.get(connection.from);
    const second = byId.get(connection.to);
    if (!first || !second || first.catalogId !== second.catalogId || !isAngleCurveCatalogId(first.catalogId)) continue;
    const firstAdjacency = adjacency.get(first.id)!;
    const secondAdjacency = adjacency.get(second.id)!;
    firstAdjacency.push(second.id);
    secondAdjacency.push(first.id);
  }
  const visited = new Set<string>();
  const duplicates = new Set<string>();
  for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
    const piece = candidates[candidateIndex]!;
    if (!isAngleCurveCatalogId(piece.catalogId) || visited.has(piece.id)) continue;
    const group = [piece.id];
    visited.add(piece.id);
    for (let index = 0; index < group.length; index++) {
      const neighbors = adjacency.get(group[index]!);
      if (!neighbors) continue;
      for (let neighborIndex = 0; neighborIndex < neighbors.length; neighborIndex++) {
        const next = neighbors[neighborIndex]!;
        if (visited.has(next)) continue;
        visited.add(next);
        group.push(next);
      }
    }
    for (let index = 1; index < group.length; index++) duplicates.add(group[index]!);
  }
  const kept: Module[] = [];
  for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
    const piece = candidates[candidateIndex]!;
    if (!duplicates.has(piece.id)) kept.push(piece);
  }
  return kept;
}

/** 网格必须两侧成对、点坐标有限，才不会在后续几何与颜色插值里生成 NaN 或抛错。 */
function hasValidMeshPoints(mesh: Mesh): boolean {
  if (!mesh || typeof mesh !== "object") return false;
  const left = mesh.left;
  const right = mesh.right;
  if (!Array.isArray(left) || !Array.isArray(right) || left.length < 2 || left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) {
    const from = left[index];
    const to = right[index];
    if (!from || !to || typeof from !== "object" || typeof to !== "object") return false;
    if (!Number.isFinite(from.x) || !Number.isFinite(from.y) || !Number.isFinite(from.z)) return false;
    if (!Number.isFinite(to.x) || !Number.isFinite(to.y) || !Number.isFinite(to.z)) return false;
  }
  return true;
}

/** 把求解结果转成可绘制的场景数据 */
export function buildTrackVisualSceneTS(layout: KLLayout, _catalog = catalog, options: SceneOptions = {}): KLVisualScene {
  const moduleDefs = _catalog;
  const visual = prepareVisualLayout(layout);
  const moduleById = new Map<string, Module>();
  for (let moduleIndex = 0; moduleIndex < visual.modules.length; moduleIndex++) {
    const module = visual.modules[moduleIndex]!;
    moduleById.set(module.id, module);
  }

  // 未建模高度列表可能来自损坏的导入数据；非可迭代值传给 Set 会抛 TypeError
  // 中断整个场景构建，按没有未建模段处理。
  const rawUnmodeled = layout.unmodeledElevation;
  const unmodeled = new Set(Array.isArray(rawUnmodeled) ? rawUnmodeled : []);
  let unmodeledIndex = -1;
  for (let index = 0; index < layout.modules.length; index++) {
    if (unmodeled.has(layout.modules[index]!.id)) {
      unmodeledIndex = index;
      break;
    }
  }
  const drawn = new Set<string>();
  const drawnCount = unmodeledIndex < 0 ? layout.modules.length : unmodeledIndex;
  for (let index = 0; index < drawnCount; index++) drawn.add(layout.modules[index]!.id);
  const solidMeshes: Mesh[] = [];
  const connectedConnections: any[] = [];
  const allConnections = layout.connections || [];
  for (let connectionIndex = 0; connectionIndex < allConnections.length; connectionIndex++) {
    const connection = allConnections[connectionIndex]!;
    if (connection.connected) connectedConnections.push(connection);
  }
  const solidMeshesByModule = new Map<string, Mesh[]>();
  const emptyMeshes: Mesh[] = [];
  const meshesByModuleSortedCache = new Map<string, Mesh[]>();
  for (let meshIndex = 0; meshIndex < visual.meshes.length; meshIndex++) {
    const mesh = visual.meshes[meshIndex]!;
    if (!drawn.has(mesh.moduleId)) continue;
    // 导入赛道的网格点可能缺失或为畸形坐标；这类网格会在包围盒、墙面与
    // 颜色插值等多处生成 NaN 或抛 TypeError，整条网格降级跳过以保住场景。
    if (!hasValidMeshPoints(mesh)) continue;
    solidMeshes.push(mesh);
    const bucket = solidMeshesByModule.get(mesh.moduleId);
    if (bucket) bucket.push(mesh);
    else solidMeshesByModule.set(mesh.moduleId, [mesh]);
  }
  const meshesByModuleSorted = (moduleId: string): Mesh[] => {
    const meshes = solidMeshesByModule.get(moduleId) ?? emptyMeshes;
    if (meshes.length <= 1) return meshes;
    let sorted = meshesByModuleSortedCache.get(moduleId);
    if (!sorted) {
      sorted = [...meshes].sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex);
      meshesByModuleSortedCache.set(moduleId, sorted);
    }
    return sorted;
  };
  const extents = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: 0, maxZ: 0 };
  let hasGeometryPoint = false;
  const includeExtentPoint = (point: Point) => {
    // 网格点可能来自损坏的导入赛道；非对象或非有限坐标会让 Math.min/max
    // 污染出 NaN 包围盒，甚至读 null.x 抛错中断整个场景构建。
    if (!point || typeof point !== "object"
      || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    hasGeometryPoint = true;
    extents.minX = Math.min(extents.minX, point.x);
    extents.maxX = Math.max(extents.maxX, point.x);
    extents.minY = Math.min(extents.minY, point.y);
    extents.maxY = Math.max(extents.maxY, point.y);
    const z = Number.isFinite(point.z) ? point.z : 0;
    extents.minZ = Math.min(extents.minZ, z);
    extents.maxZ = Math.max(extents.maxZ, z);
  };
  for (let meshIndex = 0; meshIndex < solidMeshes.length; meshIndex++) {
    const mesh = solidMeshes[meshIndex]!;
    const left = Array.isArray(mesh.left) ? mesh.left : [];
    const right = Array.isArray(mesh.right) ? mesh.right : [];
    for (let pointIndex = 0; pointIndex < left.length; pointIndex++) includeExtentPoint(left[pointIndex]!);
    for (let pointIndex = 0; pointIndex < right.length; pointIndex++) includeExtentPoint(right[pointIndex]!);
  }
  if (!hasGeometryPoint) {
    includeExtentPoint({ x: -40, y: -40, z: 0 });
    includeExtentPoint({ x: 40, y: 40, z: 0 });
  }
  const bounds = {
    minX: extents.minX - 22,
    maxX: extents.maxX + 22,
    minY: extents.minY - 22,
    maxY: extents.maxY + 22,
  };
  const ground = [
    { x: bounds.minX, y: bounds.minY, z: 0 },
    { x: bounds.maxX, y: bounds.minY, z: 0 },
    { x: bounds.maxX, y: bounds.maxY, z: 0 },
    { x: bounds.minX, y: bounds.maxY, z: 0 },
  ];

  const faces: Face[] = [];
  const lines: Line[] = [];
  const supports: KLVisualScene["supports"] = [];
  const labels: KLVisualScene["labels"] = [];
  const difficultyLabels: KLVisualScene["difficultyLabels"] = [];
  const roadPrints: KLVisualScene["roadPrints"] = [];
  const cliffCuts = visual.cliffCuts as Point[];
  const crossings = findCrossingZones(solidMeshes, layout.connections);
  const noCrossings: any[] = [];
  const crossingModuleIds = new Set<string>();
  const crossingsByModule = new Map<string, any[]>();
  for (let zoneIndex = 0; zoneIndex < crossings.length; zoneIndex++) {
    const zone = crossings[zoneIndex]!;
    crossingModuleIds.add(zone.upper);
    crossingModuleIds.add(zone.lower);
    let upperZones = crossingsByModule.get(zone.upper);
    if (!upperZones) crossingsByModule.set(zone.upper, (upperZones = []));
    upperZones.push(zone);
    if (zone.lower !== zone.upper) {
      let lowerZones = crossingsByModule.get(zone.lower);
      if (!lowerZones) crossingsByModule.set(zone.lower, (lowerZones = []));
      lowerZones.push(zone);
    }
  }
  const connectedPorts = new Set<string>();
  for (let connectionIndex = 0; connectionIndex < connectedConnections.length; connectionIndex++) {
    const connection = connectedConnections[connectionIndex]!;
    connectedPorts.add(`${connection.from}:${connection.fromPort || "outlet"}`);
    connectedPorts.add(`${connection.to}:${connection.toPort || "inlet"}`);
  }
  const visuallyJoinedCliffPorts = findVisuallyJoinedCliffPorts(visual.modules, solidMeshes);
  const inletPortKeys = new Map<string, string>();
  const outletPortKeys = new Map<string, string>();
  for (let moduleIndex = 0; moduleIndex < visual.modules.length; moduleIndex++) {
    const piece = visual.modules[moduleIndex]!;
    inletPortKeys.set(piece.id, `${piece.id}:inlet`);
    outletPortKeys.set(piece.id, `${piece.id}:outlet`);
  }

  for (let meshIndex = 0; meshIndex < solidMeshes.length; meshIndex++) {
    const mesh = solidMeshes[meshIndex]!;
    const piece = moduleById.get(mesh.moduleId)!;
    const def = moduleDefs[piece.catalogId] as any;
    if (!def?.databaseShape) continue;

    const shape = def.databaseShape as SurfaceShape & any;
    const laneShape = shape.lanes[mesh.laneIndex];
    if (!laneShape) continue;
    const isRainbowCenter = shape.key === "rainbow-changer" && shape.lanes.length === 3 && mesh.laneIndex === 0;
    const angleBankColor = isAngleBankCatalogId(piece.catalogId) ? shape.color : null;
    const wallHeight = mesh.wallHeight;
    const paintLayer = isRainbowCenter ? 1 : 0;
    const unitsPerMm = Number(def.physical?.unitsPerMm) || 1;
    const shell = (Number(shape.shellThickness) || 5) * unitsPerMm;
    const angleSlope = isAngleSlopeCatalogId(piece.catalogId);
    const slopeBaseZ = angleSlope
      ? -shell
      : (piece.visualBank ? piece.visualBank.baseZ : piece.inlet.z - (shape.originZ || 0) * unitsPerMm) - shell;
    const raisedUnderside = shape.intentionalClearance || piece.visualBank || piece.catalogId === "ramp-half" || shape.kind === "spiral";
    const lower = (point: Point): Point =>
      raisedUnderside ? { ...point, z: point.z - shell } : { ...point, z: slopeBaseZ };
    const loopLike = LOOP_LIKE_SHAPE_KINDS.has(shape.kind);
    const baseZ = piece.inlet.z - MM_TO_UNITS * (shape.originZ || 0) - 0.6;
    const poseAngleRad = (piece.pose.angle * Math.PI) / 180;
    const poseCos = Math.cos(poseAngleRad);
    const poseSin = Math.sin(poseAngleRad);
    const isCrossableRail = shape.kind === "loop";
    const baseLower = (point: Point): Point => {
      if (shape.closedMesh) return lower(point);
      if (angleSlope) return { ...point, z: slopeBaseZ };
      if (!loopLike && (shape.peak || 0) > 0) return { ...point, z: baseZ };
      return { ...point, z: point.z - 0.6 };
    };

    const meshLastIndex = mesh.left.length - 1;
    const bankNormalFor = (bank: { heading: number; bank: number; frame?: Point }): Point => {
      const heading = bank.heading;
      const bankAngle = bank.bank;
      let normal = {
        x: -Math.cos(heading) * Math.sin(bankAngle) * wallHeight,
        y: -Math.sin(heading) * Math.sin(bankAngle) * wallHeight,
        z: Math.cos(bankAngle) * wallHeight,
      };
      if (bank.frame) normal = rotateAxis(normal, bank.frame);
      return normal;
    };
    const visualBankNormal = piece.visualBank ? bankNormalFor(piece.visualBank) : null;
    const seamBankInletNormal = piece.visualSeamBank?.inlet ? bankNormalFor(piece.visualSeamBank.inlet) : null;
    const seamBankOutletNormal = piece.visualSeamBank?.outlet ? bankNormalFor(piece.visualSeamBank.outlet) : null;
    // 坡道的墙顶偏移只取决于索引与网格几何，与传入的 point/laneSide 无关；每段墙面与护栏会按同一索引重复取用，预先算好。
    let angleSlopeOffsets: Point[] | null = null;
    if (angleSlope) {
      const slopePoints = mesh.left;
      const slopeLastIndex = slopePoints.length - 1;
      const offsets: Point[] = new Array(slopePoints.length);
      for (let index = 0; index < slopePoints.length; index++) {
          const previous = mesh.left[Math.max(0, index - 1)]!;
          const next = slopePoints[Math.min(slopeLastIndex, index + 1)]!;
          const tangent = { x: next.x - previous.x, y: next.y - previous.y, z: next.z - previous.z };
          const across = {
            x: mesh.right[index]!.x - mesh.left[index]!.x,
            y: mesh.right[index]!.y - mesh.left[index]!.y,
            z: mesh.right[index]!.z - mesh.left[index]!.z,
          };
          const normalX = tangent.y * across.z - tangent.z * across.y;
          const normalY = tangent.z * across.x - tangent.x * across.z;
          const normalZ = tangent.x * across.y - tangent.y * across.x;
          const length = Math.hypot(normalX, normalY, normalZ) || 1;
          offsets[index] = { x: (normalX / length) * wallHeight, y: (normalY / length) * wallHeight, z: (normalZ / length) * wallHeight };
      }
      angleSlopeOffsets = offsets;
    }
    const wallTop = (point: Point, laneSide: Point, index: number): Point => {
      const seamBank =
        piece.visualSeamBank && (index === 0 ? piece.visualSeamBank.inlet : index === meshLastIndex ? piece.visualSeamBank.outlet : null);
      if (piece.visualBank || seamBank) {
        const normal = seamBank
          ? (index === 0 ? seamBankInletNormal : seamBankOutletNormal)!
          : visualBankNormal!;
        return { ...point, x: point.x + normal.x, y: point.y + normal.y, z: point.z + normal.z };
      }
      if (angleSlope) {
        const offset = angleSlopeOffsets![index]!;
        return {
          ...point,
          x: point.x + offset.x,
          y: point.y + offset.y,
          z: point.z + offset.z,
        };
      }
      const normalX = (laneSide.nx || 0) * wallHeight;
      const normalZ = (laneSide.nz ?? 1) * wallHeight;
      let offset = { x: normalX * poseCos, y: normalX * poseSin, z: normalZ };
      if (piece.visualFrame) offset = rotateAxis(offset, piece.visualFrame);
      return { ...point, x: point.x + offset.x, y: point.y + offset.y, z: point.z + offset.z };
    };

    let flatStraight = shape.kind === "straight" && shape.key !== "start";
    if (flatStraight) {
      const meshLeft = mesh.left;
      const meshRight = mesh.right;
      const leftZ = meshLeft[0]!.z;
      const rightZ = meshRight[0]!.z;
      for (let index = 0; index < meshLeft.length && flatStraight; index++) {
        if (Math.abs(meshLeft[index]!.z - leftZ) >= 1e-9) flatStraight = false;
      }
      for (let index = 0; index < meshRight.length && flatStraight; index++) {
        if (Math.abs(meshRight[index]!.z - rightZ) >= 1e-9) flatStraight = false;
      }
    }
    const lastIndex = mesh.left.length - 1;
    let indices: number[] = [];
    if (flatStraight) {
      const localCrossings = crossingsByModule.get(piece.id) ?? noCrossings;
      let cutStart = Infinity;
      let cutEnd = -Infinity;
      for (let index = 1; index <= lastIndex; index++) {
        const quadLeft0 = mesh.left[index - 1]!;
        const quadLeft1 = mesh.left[index]!;
        const quadRight0 = mesh.right[index - 1]!;
        const quadRight1 = mesh.right[index]!;
        let crossingHit = false;
        for (let zoneIndex = 0; zoneIndex < localCrossings.length; zoneIndex++) {
          const zone = localCrossings[zoneIndex]!;
          if (
            (quadLeft0.x >= zone.minX && quadLeft0.x <= zone.maxX && quadLeft0.y >= zone.minY && quadLeft0.y <= zone.maxY) ||
            (quadLeft1.x >= zone.minX && quadLeft1.x <= zone.maxX && quadLeft1.y >= zone.minY && quadLeft1.y <= zone.maxY) ||
            (quadRight0.x >= zone.minX && quadRight0.x <= zone.maxX && quadRight0.y >= zone.minY && quadRight0.y <= zone.maxY) ||
            (quadRight1.x >= zone.minX && quadRight1.x <= zone.maxX && quadRight1.y >= zone.minY && quadRight1.y <= zone.maxY)
          ) {
            crossingHit = true;
            break;
          }
        }
        if (crossingHit) {
          cutStart = Math.min(cutStart, index - 1);
          cutEnd = Math.max(cutEnd, index);
        }
      }
      indices =
        cutStart <= cutEnd
          ? buildCutIndices(cutStart, cutEnd, lastIndex)
          : [0, lastIndex];
    } else {
      indices = new Array(lastIndex + 1);
      for (let index = 0; index <= lastIndex; index++) indices[index] = index;
    }

    const inletConnected = connectedPorts.has(inletPortKeys.get(piece.id)!);
    const outletConnected = connectedPorts.has(outletPortKeys.get(piece.id)!);
    const worldBaseZ = Math.max(0, piece.inlet.z / MM_TO_UNITS - (shape.originZ || 0));
    const startBand = shape.key === "start" ? mesh.laneIndex / Math.max(1, shape.lanes.length - 1) : null;
    for (let segment = 1; segment < indices.length; segment++) {
      const from = indices[segment - 1]!;
      const to = indices[segment]!;
      const inletEdge = from === 0 && !inletConnected;
      const outletEdge = to === lastIndex && !outletConnected;
      const edgeKey = edgesIndex(inletEdge, outletEdge);
      const strokeEdges = STROKE_EDGES[edgeKey] as unknown as boolean[];
      const undersideEdges = UNDERSIDE_EDGES[edgeKey] as unknown as boolean[];
      const quad = [mesh.left[from]!, mesh.left[to]!, mesh.right[to]!, mesh.right[from]!];
      // Loop-style changers route a lane over the top of the piece. That
      // elevated surface is real road, not decoration: the car must be able to
      // climb it via sampleGround(). Downward ray sampling already ignores
      // surfaces above the car (gap < -0.02), so a car driving underneath is
      // not snapped onto the bridge.
      const elevatedDeck = false;
      const dbLocalZ =
        (laneShape.left[from]!.z + laneShape.left[to]!.z + laneShape.right[to]!.z + laneShape.right[from]!.z) / 4 / MM_TO_UNITS +
        (shape.originZ || 0);
      // 高度色必须按路面在场景里的真实空间高度，而不是求解层的标称海拔：
      // 横坡弯道经 visualBank 整体倾斜、下游模块被 alignChain 抬高后，实际几何高度会
      // 高于求解层高度（发夹弯中间的直道标称 106 mm、几何却在 412 mm）。旧逻辑只给
      // 横坡件按 quad 真实高度取色，普通直道仍用求解层高度，于是同一段赛道 2D/3D
      // 颜色不连续。现在所有路面统一取 quad 顶点的真实高度，颜色随实际高度渐变。
      // 普通面同样取 quad 的真实高度：quad 已含视觉层变换后的世界高度。
      const realWorldZ = (quad[0]!.z + quad[1]!.z + quad[2]!.z + quad[3]!.z) / 4 / MM_TO_UNITS;
      const colorLocalZ = realWorldZ - worldBaseZ;
      const colorT = (to - 0.5) / lastIndex;
      // 起点不再画箭头：整块按车道铺彩虹色带。t 取车道在赛道宽度中的位置，
      // surfaceColor 的 start 分支据此映射为「红→蓝」的纯色，各车道沿行进方向颜色一致。
      const roadColor =
        startBand !== null
          ? surfaceColor(shape, dbLocalZ, startBand)
          : isRainbowCenter
            ? "#FFBF00"
            : options.projectHeightColor
              ? options.projectHeightColor(colorLocalZ + worldBaseZ, shape, colorLocalZ, colorT)
              : surfaceColor(shape, dbLocalZ, colorT);

      faces.push({
        type: "road",
        moduleId: piece.id,
        laneIndex: mesh.laneIndex,
        drivable: !elevatedDeck,
        points: quad,
        color: roadColor,
        paintLayer,
        strokeEdges,
      });

      if (shape.closedMesh) {
        faces.push({
          type: "underside",
          moduleId: piece.id,
          laneIndex: mesh.laneIndex,
          paintLayer,
          points: [lower(mesh.left[from]!), lower(mesh.right[from]!), lower(mesh.right[to]!), lower(mesh.left[to]!)],
          color: "#AEB8BA",
          strokeEdges: undersideEdges,
        });
      }

      sidePairScratch[0] = mesh.left;
      sidePairScratch[1] = mesh.right;
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const side = sidePairScratch[sideIndex]!;
        const isLeft = side === mesh.left;
        if (shape.kind === "cliff" && !((mesh.laneIndex === 0 && isLeft) || (mesh.laneIndex === layout.lanes.length - 1 && !isLeft))) continue;
        // Loop-style changers route lanes across each other. Their internal
        // dividers are guide rails the chassis may cross, not hard barriers;
        // the outer edges of the track still constrain the car.
        // Even the outermost mesh edge can be an internal divider on a loop
        // changer: lanes cross and bank through the piece, so any low guide
        // rail is something a chassis can ride over. Only collision walls of
        // ordinary track pieces remain hard barriers.
        const laneSide = isLeft ? laneShape.left : laneShape.right;
        let color = "#D1D5D5";
        if (shape.key === "start") color = "#F7F6F2";
        else if (isRainbowCenter) color = "#9B790D";
        else if (angleBankColor) color = angleBankColor;
        else if (shape.heightColor && !angleSlope) color = mix(roadColor, "#D1D5D5", 0.35);
        faces.push({
          type: "wall",
          moduleId: piece.id,
          laneIndex: mesh.laneIndex,
          wallSide: isLeft ? "left" : "right",
          crossable: isCrossableRail,
          paintLayer,
          points: [side[from]!, side[to]!, wallTop(side[to]!, laneSide[to]!, to), wallTop(side[from]!, laneSide[from]!, from)],
          color,
          strokeEdges,
        });

        if ((mesh.laneIndex === 0 && isLeft) || (mesh.laneIndex === layout.lanes.length - 1 && !isLeft)) {
          faces.push({
            type: "base",
            moduleId: piece.id,
            laneIndex: mesh.laneIndex,
            wallSide: isLeft ? "left" : "right",
            paintLayer,
            points: [side[from]!, side[to]!, baseLower(side[to]!), baseLower(side[from]!)],
            color: "#CBD1D0",
            strokeEdges,
          });
        }
      }
    }

    let railSides = sidePairScratch;
    if (shape.kind === "cliff" && layout.lanes.length === 5) {
      railSides = cliffRailSidesScratch;
      cliffRailSidesScratch.length = 0;
      if (mesh.laneIndex === 0) railSides.push(mesh.left);
      if (mesh.laneIndex === 4) railSides.push(mesh.right);
    } else {
      sidePairScratch[0] = mesh.left;
      sidePairScratch[1] = mesh.right;
    }
    const hasCrossing = crossingModuleIds.has(piece.id);
    for (let sideIndex = 0; sideIndex < railSides.length; sideIndex++) {
      const side = railSides[sideIndex]!;
      const laneSide = side === mesh.left ? laneShape.left : laneShape.right;
      const railPoints: Point[] = new Array(side.length);
      for (let pointIndex = 0; pointIndex < side.length; pointIndex++) {
        railPoints[pointIndex] = wallTop(side[pointIndex]!, laneSide[pointIndex]!, pointIndex);
      }
      lines.push({
        type: "rail",
        moduleId: piece.id,
        paintLayer: shape.key === "start" ? 2 : paintLayer,
        depthBias: hasCrossing ? 4 : 0,
        color: isRainbowCenter ? "#D7A700" : "#ffffff",
        points: railPoints,
      });
    }

    if (CROSSOVER_RAINBOW_SHAPE_KINDS.has(shape.kind) && mesh.laneIndex === layout.lanes.length - 1) {
      for (let ratioIndex = 0; ratioIndex < SUPPORT_RATIOS.length; ratioIndex++) {
        const ratio = SUPPORT_RATIOS[ratioIndex]!;
        const point = mesh.left[Math.round(ratio * lastIndex)]!;
        if (point.z > 3) supports.push({ moduleId: piece.id, from: { x: point.x, y: point.y, z: 0 }, to: point, visualOnly: true });
      }
    }
  }

  const wallGroupsByModule = new Map<string, Map<string, Face[]>>();
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    if (face.type !== "wall") continue;
    let moduleGroups = wallGroupsByModule.get(face.moduleId);
    if (!moduleGroups) {
      moduleGroups = new Map<string, Face[]>();
      wallGroupsByModule.set(face.moduleId, moduleGroups);
    }
    const key = `${face.laneIndex}:${face.wallSide}`;
    const bucket = moduleGroups.get(key);
    if (bucket) bucket.push(face);
    else moduleGroups.set(key, [face]);
  }
  const wallEnds = (moduleId: string, port: string) => {
    const groups = wallGroupsByModule.get(moduleId);
    if (!groups) return noWallEnds;
    const atInlet = port === "inlet";
    const bottomIndex = atInlet ? 0 : 1;
    const topIndex = atInlet ? 3 : 2;
    const key = `${moduleId}:${port}`;
    let ends = wallEndsScratch.get(key);
    if (!ends) {
      ends = [];
      wallEndsScratch.set(key, ends);
    } else ends.length = 0;
    for (const group of groups.values()) {
      const face = atInlet ? group[0]! : group[group.length - 1]!;
      ends.push({ face, bottom: face.points[bottomIndex]!, top: face.points[topIndex]!, topIndex });
    }
    return ends;
  };
  const railLinesByModule = new Map<string, Line[]>();
  const emptyLines: readonly Line[] = Object.freeze([]);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!;
    if (line.type !== "rail" || !line.moduleId) continue;
    const bucket = railLinesByModule.get(line.moduleId);
    if (bucket) bucket.push(line);
    else railLinesByModule.set(line.moduleId, [line]);
  }

  const handledScratch = new Set<any>();
  for (let connectionIndex = 0; connectionIndex < connectedConnections.length; connectionIndex++) {
    const connection = connectedConnections[connectionIndex]!;
    const fromPort = connection.fromPort || "outlet";
    const toPort = connection.toPort || "inlet";
    const fromEnds = wallEnds(connection.from, fromPort);
    const toEnds = wallEnds(connection.to, toPort);
    handledScratch.clear();
    const handled = handledScratch;
    const matchingFrom: typeof fromEnds = [];
    const matchingTo: typeof fromEnds = [];
    const combined: typeof fromEnds = [];
    for (let fromEndIndex = 0; fromEndIndex < fromEnds.length; fromEndIndex++) {
      const fromEnd = fromEnds[fromEndIndex]!;
      if (handled.has(fromEnd)) continue;
      matchingFrom.length = 0;
      matchingTo.length = 0;
      for (let itemIndex = 0; itemIndex < fromEnds.length; itemIndex++) {
        const item = fromEnds[itemIndex]!;
        if (distanceSq(item.bottom, fromEnd.bottom) < 1e-6) matchingFrom.push(item);
      }
      for (let itemIndex = 0; itemIndex < toEnds.length; itemIndex++) {
        const item = toEnds[itemIndex]!;
        if (distanceSq(item.bottom, fromEnd.bottom) < 1e-6) matchingTo.push(item);
      }
      for (let itemIndex = 0; itemIndex < matchingFrom.length; itemIndex++) handled.add(matchingFrom[itemIndex]!);
      if (!matchingTo.length) continue;
      combined.length = 0;
      for (let itemIndex = 0; itemIndex < matchingFrom.length; itemIndex++) combined.push(matchingFrom[itemIndex]!);
      for (let itemIndex = 0; itemIndex < matchingTo.length; itemIndex++) combined.push(matchingTo[itemIndex]!);
      let topX = 0;
      let topY = 0;
      let topZ = 0;
      for (let itemIndex = 0; itemIndex < combined.length; itemIndex++) {
        const item = combined[itemIndex]!;
        topX += item.top.x || 0;
        topY += item.top.y || 0;
        topZ += item.top.z || 0;
      }
      const invCount = 1 / combined.length;
      const top = { x: topX * invCount, y: topY * invCount, z: topZ * invCount };
      for (let itemIndex = 0; itemIndex < combined.length; itemIndex++) {
        const item = combined[itemIndex]!;
        item.face.points[item.topIndex] = top;
        const railLines = railLinesByModule.get(item.face.moduleId) ?? emptyLines;
        for (let lineIndex = 0; lineIndex < railLines.length; lineIndex++) {
          const line = railLines[lineIndex]!;
          const port = matchingFrom.includes(item) ? fromPort : toPort;
          const index = port === "inlet" ? 0 : line.points.length - 1;
          if (distanceSq(line.points[index]!, item.top) < 1e-6) line.points[index] = top;
        }
      }
    }
  }

  const edgePairs = (face: Face, port: string, forShorten = false): Point[][] => {
    let pairs: ReadonlyArray<readonly [number, number]>;
    if (face.type === "underside") {
      pairs = port === "inlet" ? EDGE_PAIRS_UNDERSIDE_INLET : EDGE_PAIRS_UNDERSIDE_OUTLET;
    } else if (forShorten) {
      pairs = port === "inlet" ? EDGE_PAIRS_SHORTEN_INLET : EDGE_PAIRS_SHORTEN_OUTLET;
    } else pairs = port === "inlet" ? EDGE_PAIRS_INLET : EDGE_PAIRS_OUTLET;
    const result: Point[][] = new Array(pairs.length);
    for (let pairIndex = 0; pairIndex < pairs.length; pairIndex++) {
      const [a, b] = pairs[pairIndex]!;
      result[pairIndex] = [face.points[a]!, face.points[b]!];
    }
    return result;
  };
  const shortenedEdgeInto = (face: Face, port: string, out: Point[]): void => {
    const pairs = face.type === "underside"
      ? (port === "inlet" ? EDGE_PAIRS_UNDERSIDE_INLET : EDGE_PAIRS_UNDERSIDE_OUTLET)
      : (port === "inlet" ? EDGE_PAIRS_SHORTEN_INLET : EDGE_PAIRS_SHORTEN_OUTLET);
    for (let index = 0; index < pairs.length; index++) {
      const pair = pairs[index]!;
      const a = face.points[pair[0]]!;
      const b = face.points[pair[1]]!;
      const length = distance(a, b) || 1;
      const ratio = Math.min(0.75, 0.35 * length) / length;
      out[index] = { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio, z: a.z + (b.z - a.z) * ratio };
    }
  };
  const shortenedA: Point[] = [];
  const shortenedB: Point[] = [];
  // 在生成任何盖片前先固定分组，后续新增的 seam-cover 不参与配对。
  const coverGroups = new Map<string, Map<string, Face[]>>();
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    const key = `${face.moduleId}:${face.type}`;
    let group = coverGroups.get(key);
    if (!group) coverGroups.set(key, (group = new Map()));
    const laneKey = `${face.laneIndex ?? ""}:${face.wallSide || ""}`;
    let bucket = group.get(laneKey);
    if (!bucket) group.set(laneKey, (bucket = []));
    bucket.push(face);
  }
  const facesAtEdges = (type: string, moduleId: string, port: string) => {
    const groups = coverGroups.get(`${moduleId}:${type}`) || emptyFaceGroups;
    const edges: Face[] = [];
    for (const group of groups.values()) edges.push(port === "inlet" ? group[0]! : group[group.length - 1]!);
    return edges;
  };
  const edgeCenter = (face: Face, port: string) => {
    let first: number;
    let second: number;
    if (face.type === "underside") {
      first = port === "inlet" ? 0 : 3;
      second = port === "inlet" ? 1 : 2;
    } else {
      first = port === "inlet" ? 0 : 1;
      second = port === "inlet" ? 3 : 2;
    }
    return midpoint(face.points[first]!, face.points[second]!);
  };

  for (let connectionIndex = 0; connectionIndex < connectedConnections.length; connectionIndex++) {
    const connection = connectedConnections[connectionIndex]!;
    const fromPort = connection.fromPort || "outlet";
    const toPort = connection.toPort || "inlet";
    const isJump =
      moduleById.get(connection.from)?.databaseShape?.kind === "single-side-jump" ||
      moduleById.get(connection.to)?.databaseShape?.kind === "single-side-jump";
    // 跳台出口朝向的三角值按模块缓存：四种盖片会反复用同一模块的同一端口。
    const jumpOutletCache = new Map<string, { x: number; y: number; cos: number; sin: number }>();
    const jumpOutletOf = (moduleId: string) => {
      let entry = jumpOutletCache.get(moduleId);
      if (!entry) {
        const outlet = moduleById.get(moduleId)!.outlet;
        const heading = (outlet.heading * Math.PI) / 180;
        entry = { x: outlet.x, y: outlet.y, cos: Math.cos(heading), sin: Math.sin(heading) };
        jumpOutletCache.set(moduleId, entry);
      }
      return entry;
    };

    const relevantFaces = (moduleId: string, port: string, type: string) => {
      let list = facesAtEdges(type, moduleId, port);
      const piece = moduleById.get(moduleId)!;
      if (!isJump || port !== "outlet" || !piece) return list;
      const outlet = jumpOutletOf(moduleId);
      list = list.filter((face) => {
        const center = edgeCenter(face, port);
        return Math.abs((center.x - outlet.x) * outlet.cos + (center.y - outlet.y) * outlet.sin) < 0.001;
      });
      return list;
    };

    const addCovers = (type: string, coverType: string, layer: number) => {
      const fromList = relevantFaces(connection.from, fromPort, type);
      const toList = relevantFaces(connection.to, toPort, type);
      const toCenters: Array<ReturnType<typeof edgeCenter>> = new Array(toList.length);
      for (let centerIndex = 0; centerIndex < toList.length; centerIndex++) {
        toCenters[centerIndex] = edgeCenter(toList[centerIndex]!, toPort);
      }
      for (let fromIndex = 0; fromIndex < fromList.length; fromIndex++) {
        const fromFace = fromList[fromIndex]!;
        if (!toList.length) break;
        const center = edgeCenter(fromFace, fromPort);
        let nearest = 0;
        let nearestDistanceSq = distanceSq(center, toCenters[0]!);
        for (let index = 1; index < toList.length; index++) {
          const valueSq = distanceSq(center, toCenters[index]!);
          if (valueSq < nearestDistanceSq) {
            nearestDistanceSq = valueSq;
            nearest = index;
          }
        }
        if (isJump && nearestDistanceSq > 1) continue;
        const toFace = toList.splice(nearest, 1)[0]!;
        toCenters.splice(nearest, 1);
        if (type === "base" || type === "underside") {
          const fromEdge = edgePairs(fromFace, fromPort);
          const toEdge = edgePairs(toFace, toPort);
          const same = Math.max(distance(fromEdge[0]![0]!, toEdge[0]![0]!), distance(fromEdge[0]![1]!, toEdge[0]![1]!));
          const crossed = Math.max(distance(fromEdge[0]![0]!, toEdge[0]![1]!), distance(fromEdge[0]![1]!, toEdge[0]![0]!));
          if (Math.min(same, crossed) > 1) continue;
        }
        shortenedEdgeInto(fromFace, fromPort, shortenedA);
        shortenedEdgeInto(toFace, toPort, shortenedB);
        const bSwapped = distance(shortenedA[0]!, shortenedB[1]!) + distance(shortenedA[1]!, shortenedB[0]!)
          < distance(shortenedA[0]!, shortenedB[0]!) + distance(shortenedA[1]!, shortenedB[1]!);
        const b0 = bSwapped ? shortenedB[1]! : shortenedB[0]!;
        const b1 = bSwapped ? shortenedB[0]! : shortenedB[1]!;
        faces.push({
          type: coverType,
          moduleId: connection.to,
          fromModuleId: connection.from,
          toModuleId: connection.to,
          laneIndex: toFace.laneIndex,
          wallSide: toFace.wallSide,
          paintLayer: layer,
          points: [shortenedA[0]!, b0, b1, shortenedA[1]!],
          color: toFace.color,
          strokeEdges: [false, false, false, false],
        });
      }
    };
    addCovers("road", "seam-cover", 2);
    addCovers("underside", "seam-underside-cover", 2);
    addCovers("base", "seam-base-cover", 3);
    addCovers("wall", "seam-wall-cover", 4);
  }

  for (let pieceIndex = 0; pieceIndex < visual.modules.length; pieceIndex++) {
    const piece = visual.modules[pieceIndex]!;
    if (!drawn.has(piece.id)) continue;
    const def = moduleDefs[piece.catalogId] as any;
    const shape = def?.databaseShape;
    if (!shape || (!shape.closedMesh && shape.kind !== "cliff" && !def.label?.includes("马鞍"))) continue;
    const unitsPerMm = Number(def.physical?.unitsPerMm) || 1;
    const shell = (Number(shape.shellThickness) || 5) * unitsPerMm;
    const fallbackZ = (piece.visualBank ? piece.visualBank.baseZ : piece.inlet.z - (shape.originZ || 0) * unitsPerMm) - shell;
    const lowerCap = (point: Point): Point => (shape.intentionalClearance || piece.visualBank ? { ...point, z: point.z - shell } : { ...point, z: fallbackZ });
    const perLane = shape.kind === "cliff" || shape.kind === "single-side-jump" ? meshesByModuleSorted(piece.id) : null;
    for (let portIndex = 0; portIndex < PORT_NAMES.length; portIndex++) {
      const port = PORT_NAMES[portIndex]!;
      const portKey = `${piece.id}:${port}`;
      if (connectedPorts.has(portKey) || visuallyJoinedCliffPorts.has(portKey)) continue;
      if (shape.kind === "single-side-jump" && port === "outlet") {
        const angle = (piece.outlet.heading * Math.PI) / 180;
        const forward = { x: Math.cos(angle), y: Math.sin(angle) };
        const laneMeshes = perLane || [];
        for (let meshIndex = 0; meshIndex < laneMeshes.length; meshIndex++) {
          const mesh = laneMeshes[meshIndex]!;
          const left = mesh.left.at(-1)!;
          const right = mesh.right.at(-1)!;
          const center = midpoint(left, right);
          const projection = (center.x - piece.outlet.x) * forward.x + (center.y - piece.outlet.y) * forward.y;
          if (Math.abs(projection) > 0.001) continue;
          faces.push({
            type: "end-cap",
            moduleId: piece.id,
            portName: port,
            laneIndex: mesh.laneIndex,
            points: [left, right, lowerCap(right), lowerCap(left)],
            color: "#9AA5A8",
          });
        }
      } else {
        const index = port === "inlet" ? 0 : -1;
        const endpoint = (points: Point[] | undefined) => points?.[index === 0 ? 0 : points.length - 1] as Point | undefined;
        const first = endpoint(perLane?.[0]?.left) ?? endpoint(piece.boundaries[0]);
        const last = endpoint(perLane?.[perLane.length - 1]?.right) ?? endpoint(piece.boundaries[piece.boundaries.length - 1]);
        if (!first || !last) continue;
        faces.push({
          type: "end-cap",
          moduleId: piece.id,
          portName: port,
          points: [first, last, lowerCap(last), lowerCap(first)],
          color: "#9AA5A8",
        });
      }
    }
  }

  for (let pieceIndex = 0; pieceIndex < visual.modules.length; pieceIndex++) {
    const piece = visual.modules[pieceIndex]!;
    if (!drawn.has(piece.id)) continue;
    const def = moduleDefs[piece.catalogId] as any;
    if (def?.family !== "ramp") continue;
    const meshes = solidMeshesByModule.get(piece.id) ?? emptyMeshes;
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      labels.push({
        moduleId: piece.id,
        text: (def.label as string).replace(/^JCJC\s*/, ""),
        point: point[Math.floor(point.length / 2)],
      });
    }
  }

  for (let pieceIndex = 0; pieceIndex < visual.modules.length; pieceIndex++) {
    const piece = visual.modules[pieceIndex]!;
    if (!drawn.has(piece.id) || !roadPrintLabelsFor(piece.catalogId)) continue;
    const meshes = meshesByModuleSorted(piece.id);
    const printFaces = roadPrintFaces(piece.catalogId, meshes, "3d");
    for (let faceIndex = 0; faceIndex < printFaces.length; faceIndex++) {
      const face = printFaces[faceIndex]!;
      roadPrints.push({ ...face, moduleId: piece.id });
    }
  }

  const labelIds = new Set<string>();
  const difficultyModules = difficultyLabelModules(layout, moduleDefs);
  for (let labelIndex = 0; labelIndex < difficultyModules.length; labelIndex++) labelIds.add(difficultyModules[labelIndex]!.id);
  for (let pieceIndex = 0; pieceIndex < visual.modules.length; pieceIndex++) {
    const piece = visual.modules[pieceIndex]!;
    if (!drawn.has(piece.id) || !labelIds.has(piece.id)) continue;
    const meshes = solidMeshesByModule.get(piece.id) ?? emptyMeshes;
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      difficultyLabels.push({
        moduleId: piece.id,
        text: difficultyLabelText(layout, piece, moduleDefs),
        point: point[Math.floor(point.length / 2)],
      });
    }
  }

  for (let connectionIndex = 0; connectionIndex < connectedConnections.length; connectionIndex++) {
    const connection = connectedConnections[connectionIndex]!;
    const port = connection.toPort || "inlet";
    const index = port === "inlet" ? 0 : -1;
    for (let meshIndex = 0; meshIndex < solidMeshes.length; meshIndex++) {
      const mesh = solidMeshes[meshIndex]!;
      if (mesh.moduleId !== connection.to) continue;
      const left = mesh.left[index === 0 ? 0 : mesh.left.length - 1]!;
      const right = mesh.right[index === 0 ? 0 : mesh.right.length - 1]!;
      lines.push({
        type: "seam",
        moduleId: mesh.moduleId,
        color: "#C6C3BD",
        paintLayer: 2,
        depthBias: 1,
        points: [{ ...left, z: left.z + 0.05 }, { ...right, z: right.z + 0.05 }],
      });
    }
  }

  const cliffCandidates = [...cliffCuts];
  for (let pieceIndex = 0; pieceIndex < visual.modules.length; pieceIndex++) {
    const piece = visual.modules[pieceIndex]!;
    if (drawn.has(piece.id) && piece.databaseShape?.kind === "cliff") cliffCandidates.push(piece.inlet, piece.outlet);
  }
  const dropHandled = new Set<string>();
  for (let cutIndex = 0; cutIndex < cliffCandidates.length; cutIndex++) {
    const cut = cliffCandidates[cutIndex]!;
    if (!cut) continue;
    for (let moduleIndex = 0; moduleIndex < visual.modules.length; moduleIndex++) {
      const piece = visual.modules[moduleIndex]!;
      if (!drawn.has(piece.id)) continue;
      for (let portIndex = 0; portIndex < PORT_NAMES.length; portIndex++) {
        const port = PORT_NAMES[portIndex]!;
        const point = piece[port];
        const key = `${piece.id}:${port}`;
        if (!point || distanceSq(point, cut) >= 0.0001 || point.z <= cut.z + 1 || dropHandled.has(key)) continue;
        dropHandled.add(key);
        const meshes = meshesByModuleSorted(piece.id);
        if (!meshes.length) continue;
        const index = port === "inlet" ? 0 : -1;
        const upperLeft = meshes[0]!.left[index === 0 ? 0 : meshes[0]!.left.length - 1]!;
        const upperRight = meshes[meshes.length - 1]!.right[index === 0 ? 0 : meshes[meshes.length - 1]!.right.length - 1]!;
        const leftEdge = clone(upperLeft);
        const rightEdge = clone(upperRight);
        const edge = [leftEdge, rightEdge];
        faces.push({
          type: "drop-face",
          moduleId: piece.id,
          points: [leftEdge, rightEdge, { ...rightEdge, z: cut.z }, { ...leftEdge, z: cut.z }],
          color: "rgba(201,71,76,0.55)",
          paintLayer: 0,
          strokeEdges: [true, true, true, true],
        });
        lines.push({ type: "rail", moduleId: piece.id, color: "#F08A8E", points: edge, depthBias: 0.5 });
      }
    }
  }

  let rainbowTilt: any;
  let curveModule: any;
  let bankStraight: any;
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const module = layout.modules[moduleIndex]!;
    if (!rainbowTilt && moduleDefs[module.catalogId]?.databaseShape?.rainbowRoundedTiltDeg) rainbowTilt = module;
    if (!curveModule && isAngleCurveCatalogId(module.catalogId)) curveModule = module;
    if (!bankStraight && /^bank-straight-(20|30|45|60)$/.test(module.catalogId)) bankStraight = module;
    if (rainbowTilt && curveModule && bankStraight) break;
  }
  const family = angleFamilyFromCatalogId(curveModule?.catalogId ?? "");
  const familyNumber = Number(family);
  const slopeCatalogId = angleSlopeCatalogId(familyNumber, 5);
  let matchingBank = bankStraight?.catalogId === `bank-straight-${family}` ? bankStraight : undefined;
  if (!matchingBank) {
    for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
      const module = layout.modules[moduleIndex]!;
      if ((familyNumber === 3 || familyNumber === 5) && module.catalogId === slopeCatalogId) {
        matchingBank = module;
        break;
      }
    }
  }
  let pairing: any = null;
  if (layout.modules.length === 2 && curveModule && matchingBank) {
    for (let connectionIndex = 0; connectionIndex < layout.connections.length; connectionIndex++) {
      const connection = layout.connections[connectionIndex]!;
      if (
        connection.connected &&
        (connection.from === curveModule.id || connection.to === curveModule.id) &&
        (connection.from === matchingBank.id || connection.to === matchingBank.id)
      ) {
        pairing = connection;
        break;
      }
    }
  }
  const curvePort = pairing ? (pairing.from === curveModule!.id ? pairing.fromPort || "outlet" : pairing.toPort || "inlet") : null;
  const entry = curvePort ? (curveModule![curvePort] as Point) : null;
  const exit = curvePort ? (curveModule![curvePort === "inlet" ? "outlet" : "inlet"] as Point) : null;
  const bankAngle = matchingBank ? (matchingBank.pose.angle * Math.PI) / 180 : 0;
  const reversed =
    entry && exit && (exit.x - entry.x) * -Math.sin(bankAngle) + (exit.y - entry.y) * Math.cos(bankAngle) < -1e-6;
  const tiltBase = matchingBank?.catalogId.startsWith("bank-straight-") ? Math.PI / 6 : -0.42 * Math.PI;
  const previewYaw = reversed ? Math.PI - 2 * bankAngle - tiltBase : undefined;

  const hiddenAfterUnknownIds: string[] = [];
  if (unmodeledIndex >= 0) {
    for (let index = unmodeledIndex + 1; index < layout.modules.length; index++) {
      hiddenAfterUnknownIds.push(layout.modules[index]!.id);
    }
  }

  return {
    bounds,
    ground,
    extents,
    faces,
    lines,
    supports,
    labels,
    difficultyLabels,
    roadPrints,
    cliffCuts,
    crossings,
    moduleCount: layout.modules.length,
    previewYaw:
      previewYaw ??
      (curveModule
        ? bankStraight
          ? Math.PI / 6
          : -0.42 * Math.PI
        : layout.modules.length === 1 && rainbowTilt
          ? (-70 * Math.PI) / 180 + (layout.modules[0]!.pose.angle * Math.PI) / 180
          : undefined),
    unknownModuleIds: [...unmodeled],
    hiddenAfterUnknownIds,
    visualSupportsOnly: true,
  } as unknown as KLVisualScene;
}
