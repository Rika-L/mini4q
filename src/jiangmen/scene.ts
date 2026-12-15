/**
 * buildTrackVisualScene 的轨道场景构建实现。
 * 依次生成路面、墙面、底座、护栏、接缝、端盖、路印与标注；
 * 高度色通过显式 projectHeightColor 参数注入，不再修改生成文件。
 */
import type { KLLayout, KLVisualScene } from "./types";
import { catalog } from "./catalog";
import { mix, surfaceColor, type SurfaceShape } from "./colors";
import { rampVisualFor } from "./ramp-visual";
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

const clone = (point: Point) => ({ ...point });
const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: (a.z + b.z) / 2,
});
const centerOf = (points: Point[]): Point => {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const point of points) {
    x += (point.x || 0) / points.length;
    y += (point.y || 0) / points.length;
    z += (point.z || 0) / points.length;
  }
  return { x, y, z };
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const cross = (a: Point, b: Point): Point => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const rotateAxis = (point: Point, frame: Point): Point => {
  const axis = frame.axis;
  const dot = point.x * axis.x + point.y * axis.y + point.z * axis.z;
  const rotated = cross(axis, point);
  return {
    x: point.x * frame.cosine + rotated.x * frame.sine + axis.x * dot * (1 - frame.cosine),
    y: point.y * frame.cosine + rotated.y * frame.sine + axis.y * dot * (1 - frame.cosine),
    z: point.z * frame.cosine + rotated.z * frame.sine + axis.z * dot * (1 - frame.cosine),
  };
};
const dedupe = (values: number[]) => [...new Set(values)];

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
    adjacency.get(first.id)!.push(second.id);
    adjacency.get(second.id)!.push(first.id);
  }
  const visited = new Set<string>();
  const duplicates = new Set<string>();
  for (const module of candidates) {
    if (!isAngleCurveCatalogId(module.catalogId) || visited.has(module.id)) continue;
    const group = [module.id];
    visited.add(module.id);
    for (let index = 0; index < group.length; index++) {
      for (const next of adjacency.get(group[index]!) || []) {
        if (visited.has(next)) continue;
        visited.add(next);
        group.push(next);
      }
    }
    group.slice(1).forEach((id) => duplicates.add(id));
  }
  return candidates.filter((module: Module) => !duplicates.has(module.id));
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
  const moduleById = new Map<string, Module>(visual.modules.map((module: Module) => [module.id, module]));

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
    const meshes = solidMeshesByModule.get(moduleId) || [];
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
  const supports: any[] = [];
  const labels: any[] = [];
  const difficultyLabels: any[] = [];
  const roadPrints: any[] = [];
  const cliffCuts = visual.cliffCuts as Point[];
  const crossings = findCrossingZones(solidMeshes, layout.connections);
  const connectedPorts = new Set(
    connectedConnections.flatMap((connection: any) => [
      `${connection.from}:${connection.fromPort || "outlet"}`,
      `${connection.to}:${connection.toPort || "inlet"}`,
    ]),
  );
  const visuallyJoinedCliffPorts = findVisuallyJoinedCliffPorts(visual.modules, solidMeshes);

  for (const mesh of solidMeshes) {
    const module = moduleById.get(mesh.moduleId)!;
    const def = moduleDefs[module.catalogId] as any;
    if (!def?.databaseShape) continue;

    const shape = def.databaseShape as SurfaceShape & any;
    const laneShape = shape.lanes[mesh.laneIndex];
    if (!laneShape) continue;
    const isRainbowCenter = shape.key === "rainbow-changer" && shape.lanes.length === 3 && mesh.laneIndex === 0;
    const angleBankColor = isAngleBankCatalogId(module.catalogId) ? shape.color : null;
    const wallHeight = mesh.wallHeight;
    const paintLayer = isRainbowCenter ? 1 : 0;
    const unitsPerMm = Number(def.physical?.unitsPerMm) || 1;
    const shell = (Number(shape.shellThickness) || 5) * unitsPerMm;
    const slopeBaseZ = isAngleSlopeCatalogId(module.catalogId)
      ? -shell
      : (module.visualBank ? module.visualBank.baseZ : module.inlet.z - (shape.originZ || 0) * unitsPerMm) - shell;
    const raisedUnderside = shape.intentionalClearance || module.visualBank || module.catalogId === "ramp-half" || shape.kind === "spiral";
    const lower = (point: Point): Point =>
      raisedUnderside ? { ...point, z: point.z - shell } : { ...point, z: slopeBaseZ };
    const loopLike = ["crossover", "rainbow", "loop"].includes(shape.kind);
    const angleSlope = isAngleSlopeCatalogId(module.catalogId);
    const ramp = rampVisualFor(shape, module.inlet.z);
    const baseZ = module.inlet.z - MM_TO_UNITS * (shape.originZ || 0) - 0.6;
    const baseLower = (point: Point): Point => {
      if (shape.closedMesh) return lower(point);
      if (angleSlope) return { ...point, z: slopeBaseZ };
      if (!loopLike && (shape.peak || 0) > 0) return { ...point, z: baseZ };
      return { ...point, z: point.z - 0.6 };
    };
    const isRampLane = ramp?.laneIndices.includes(mesh.laneIndex) ?? false;
    const rampGround = (point: Point): Point => ({ ...point, z: ramp!.groundZ });

    const wallTop = (point: Point, laneSide: Point, index: number): Point => {
      const lastIndex = mesh.left.length - 1;
      const seamBank =
        module.visualSeamBank && (index === 0 ? module.visualSeamBank.inlet : index === lastIndex ? module.visualSeamBank.outlet : null);
      if (module.visualBank || seamBank) {
        const bank = seamBank || module.visualBank;
        const heading = bank.heading;
        const bankAngle = bank.bank;
        let normal = {
          x: -Math.cos(heading) * Math.sin(bankAngle) * wallHeight,
          y: -Math.sin(heading) * Math.sin(bankAngle) * wallHeight,
          z: Math.cos(bankAngle) * wallHeight,
        };
        if (bank.frame) normal = rotateAxis(normal, bank.frame);
        return { ...point, x: point.x + normal.x, y: point.y + normal.y, z: point.z + normal.z };
      }
      if (angleSlope) {
        const previous = mesh.left[Math.max(0, index - 1)]!;
        const next = mesh.left[Math.min(mesh.left.length - 1, index + 1)]!;
        const tangent = { x: next.x - previous.x, y: next.y - previous.y, z: next.z - previous.z };
        const across = {
          x: mesh.right[index]!.x - mesh.left[index]!.x,
          y: mesh.right[index]!.y - mesh.left[index]!.y,
          z: mesh.right[index]!.z - mesh.left[index]!.z,
        };
        const normal = cross(tangent, across);
        const length = Math.hypot(normal.x, normal.y, normal.z) || 1;
        return {
          ...point,
          x: point.x + (normal.x / length) * wallHeight,
          y: point.y + (normal.y / length) * wallHeight,
          z: point.z + (normal.z / length) * wallHeight,
        };
      }
      const angle = (module.pose.angle * Math.PI) / 180;
      const normalX = (laneSide.nx || 0) * wallHeight;
      const normalZ = (laneSide.nz ?? 1) * wallHeight;
      let offset = { x: normalX * Math.cos(angle), y: normalX * Math.sin(angle), z: normalZ };
      if (module.visualFrame) offset = rotateAxis(offset, module.visualFrame);
      return { ...point, x: point.x + offset.x, y: point.y + offset.y, z: point.z + offset.z };
    };

    const flatStraight =
      shape.kind === "straight" &&
      shape.key !== "start" &&
      [mesh.left, mesh.right].every((line: Point[]) => line.every((point: Point) => Math.abs(point.z - line[0]!.z) < 1e-9));
    const lastIndex = mesh.left.length - 1;
    let indices: number[] = [];
    if (flatStraight) {
      const localCrossings = crossings.filter((zone: any) => zone.upper === module.id || zone.lower === module.id);
      let cutStart = Infinity;
      let cutEnd = -Infinity;
      for (let index = 1; index <= lastIndex; index++) {
        const quad = [mesh.left[index - 1]!, mesh.left[index]!, mesh.right[index]!, mesh.right[index - 1]!];
        if (
          localCrossings.some((zone: any) =>
            quad.some((point: Point) => point.x >= zone.minX && point.x <= zone.maxX && point.y >= zone.minY && point.y <= zone.maxY),
          )
        ) {
          cutStart = Math.min(cutStart, index - 1);
          cutEnd = Math.max(cutEnd, index);
        }
      }
      indices =
        cutStart <= cutEnd
          ? dedupe([0, cutStart, ...Array.from({ length: cutEnd - cutStart + 1 }, (_, index) => cutStart + index), lastIndex])
          : [0, lastIndex];
    } else {
      indices = Array.from({ length: lastIndex + 1 }, (_, index) => index);
    }

    const inletConnected = connectedPorts.has(`${module.id}:inlet`);
    const outletConnected = connectedPorts.has(`${module.id}:outlet`);
    for (let segment = 1; segment < indices.length; segment++) {
      const from = indices[segment - 1]!;
      const to = indices[segment]!;
      const inletEdge = from === 0 && !inletConnected;
      const outletEdge = to === lastIndex && !outletConnected;
      const edgeKey = edgesIndex(inletEdge, outletEdge);
      const strokeEdges = STROKE_EDGES[edgeKey] as unknown as boolean[];
      const undersideEdges = UNDERSIDE_EDGES[edgeKey] as unknown as boolean[];
      const quad = [mesh.left[from]!, mesh.left[to]!, mesh.right[to]!, mesh.right[from]!];
      // Loop-style changers route a lane over the top of the module. That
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
      const worldBaseZ = Math.max(0, module.inlet.z / MM_TO_UNITS - (shape.originZ || 0));
      const visualBankZ =
        options.projectHeightColor && module.visualBank && isAngleBankCatalogId(module.catalogId)
          ? (quad[0]!.z + quad[1]!.z + quad[2]!.z + quad[3]!.z) / 4 / MM_TO_UNITS
          : null;
      // 普通面同样取 quad 的真实高度：quad 已含视觉层变换后的世界高度。
      const realWorldZ = (quad[0]!.z + quad[1]!.z + quad[2]!.z + quad[3]!.z) / 4 / MM_TO_UNITS;
      const colorLocalZ = visualBankZ === null ? realWorldZ - worldBaseZ : visualBankZ - worldBaseZ;
      const colorT = (to - 0.5) / lastIndex;
      // 起点不再画箭头：整块按车道铺彩虹色带。t 取车道在赛道宽度中的位置，
      // surfaceColor 的 start 分支据此映射为「红→蓝」的纯色，各车道沿行进方向颜色一致。
      const startBand = shape.key === "start" ? mesh.laneIndex / Math.max(1, shape.lanes.length - 1) : null;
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
        moduleId: module.id,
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
          moduleId: module.id,
          laneIndex: mesh.laneIndex,
          paintLayer,
          points: [lower(mesh.left[from]!), lower(mesh.right[from]!), lower(mesh.right[to]!), lower(mesh.left[to]!)],
          color: "#AEB8BA",
          strokeEdges: undersideEdges,
        });
      }

      for (const side of [mesh.left, mesh.right] as Point[][]) {
        const isLeft = side === mesh.left;
        if (shape.kind === "cliff" && !((mesh.laneIndex === 0 && isLeft) || (mesh.laneIndex === layout.lanes.length - 1 && !isLeft))) continue;
        // Loop-style changers route lanes across each other. Their internal
        // dividers are guide rails the chassis may cross, not hard barriers;
        // the outer edges of the track still constrain the car.
        // Even the outermost mesh edge can be an internal divider on a loop
        // changer: lanes cross and bank through the piece, so any low guide
        // rail is something a chassis can ride over. Only collision walls of
        // ordinary track pieces remain hard barriers.
        // 飞鼠的两条坡道斜跨在五条主车道之上；其侧墙是底盘可跨越的导向护栏，
        // 不是把主车道封死的硬障碍。与 loop 换道器同理，仅放宽物理碰撞，外观仍保留墙线。
        const isCrossableRail = shape.kind === "loop" || isRampLane;
        const laneSide = isLeft ? laneShape.left : laneShape.right;
        let color = "#D1D5D5";
        if (shape.key === "start") color = "#F7F6F2";
        else if (isRainbowCenter) color = "#9B790D";
        else if (angleBankColor) color = angleBankColor;
        else if (shape.heightColor && !isAngleSlopeCatalogId(module.catalogId)) color = mix(roadColor, "#D1D5D5", 0.35);
        faces.push({
          type: "wall",
          moduleId: module.id,
          laneIndex: mesh.laneIndex,
          wallSide: isLeft ? "left" : "right",
          crossable: isCrossableRail,
          paintLayer,
          points: [side[from]!, side[to]!, wallTop(side[to]!, laneSide[to]!, to), wallTop(side[from]!, laneSide[from]!, from)],
          color,
          strokeEdges,
        });

        // 跳台两侧是从路面垂直落到地面的实体坡体侧壁；不生成门形支柱。
        if (isRampLane) {
          faces.push({
            type: "base",
            moduleId: module.id,
            laneIndex: mesh.laneIndex,
            wallSide: isLeft ? "left" : "right",
            paintLayer,
            points: [side[from]!, side[to]!, rampGround(side[to]!), rampGround(side[from]!)],
            color: "#B8C0C2",
            strokeEdges,
          });
        }

        if ((mesh.laneIndex === 0 && isLeft) || (mesh.laneIndex === layout.lanes.length - 1 && !isLeft)) {
          faces.push({
            type: "base",
            moduleId: module.id,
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

    const railSides = (shape.kind === "cliff" && layout.lanes.length === 5
      ? [
          ...(mesh.laneIndex === 0 ? [mesh.left] : []),
          ...(mesh.laneIndex === 4 ? [mesh.right] : []),
        ]
      : [mesh.left, mesh.right]) as Point[][];
    const hasCrossing = crossings.some((zone: any) => zone.upper === module.id || zone.lower === module.id);
    for (const side of railSides) {
      const laneSide = side === mesh.left ? laneShape.left : laneShape.right;
      lines.push({
        type: "rail",
        moduleId: module.id,
        paintLayer: shape.key === "start" ? 2 : paintLayer,
        depthBias: hasCrossing ? 4 : 0,
        color: isRainbowCenter ? "#D7A700" : "#ffffff",
        points: side.map((point: Point, index: number) => wallTop(point, laneSide[index]!, index)),
      });
    }

    if (["crossover", "rainbow"].includes(shape.kind) && mesh.laneIndex === layout.lanes.length - 1) {
      for (const ratio of [0.22, 0.78]) {
        const point = mesh.left[Math.round(ratio * lastIndex)]!;
        if (point.z > 3) supports.push({ moduleId: module.id, from: { x: point.x, y: point.y, z: 0 }, to: point, visualOnly: true });
      }
    }
  }

  const wallGroupsByModule = new Map<string, Map<string, Face[]>>();
  for (const face of faces) {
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
    if (!groups) return [];
    const bottomIndex = port === "inlet" ? 0 : 1;
    const topIndex = port === "inlet" ? 3 : 2;
    return [...groups.values()].map((group) => {
      const face = port === "inlet" ? group[0]! : group.at(-1)!;
      return { face, bottom: face.points[bottomIndex]!, top: face.points[topIndex]!, topIndex };
    });
  };
  const railLinesByModule = new Map<string, Line[]>();
  for (const line of lines) {
    if (line.type !== "rail" || !line.moduleId) continue;
    const bucket = railLinesByModule.get(line.moduleId);
    if (bucket) bucket.push(line);
    else railLinesByModule.set(line.moduleId, [line]);
  }

  for (const connection of connectedConnections) {
    const fromPort = connection.fromPort || "outlet";
    const toPort = connection.toPort || "inlet";
    const fromEnds = wallEnds(connection.from, fromPort);
    const toEnds = wallEnds(connection.to, toPort);
    const handled = new Set<any>();
    for (const fromEnd of fromEnds) {
      if (handled.has(fromEnd)) continue;
      const matchingFrom = fromEnds.filter((item) => distance(item.bottom, fromEnd.bottom) < 0.001);
      const matchingTo = toEnds.filter((item) => distance(item.bottom, fromEnd.bottom) < 0.001);
      matchingFrom.forEach((item) => handled.add(item));
      if (!matchingTo.length) continue;
      const combined = matchingFrom.concat(matchingTo);
      const top = centerOf(combined.map((item) => item.top));
      for (const item of combined) {
        item.face.points[item.topIndex] = top;
        for (const line of railLinesByModule.get(item.face.moduleId) ?? []) {
          const port = matchingFrom.includes(item) ? fromPort : toPort;
          const index = port === "inlet" ? 0 : line.points.length - 1;
          if (distance(line.points[index]!, item.top) < 0.001) line.points[index] = top;
        }
      }
    }
  }

  const edgePairs = (face: Face, port: string, forShorten = false): Point[][] => {
    let pairs: Array<[number, number]>;
    if (face.type === "underside") {
      pairs = port === "inlet" ? [[0, 1], [3, 2]] : [[3, 2], [0, 1]];
    } else if (forShorten) {
      pairs = port === "inlet" ? [[0, 1], [3, 2]] : [[1, 0], [2, 3]];
    } else pairs = port === "inlet" ? [[0, 3], [1, 2]] : [[1, 2], [0, 3]];
    return pairs.map(([a, b]) => [face.points[a]!, face.points[b]!]);
  };
  const shortenedEdge = (face: Face, port: string): Point[] =>
    edgePairs(face, port, true).map(([a, b]) => {
      const length = distance(a, b) || 1;
      const ratio = Math.min(0.75, 0.35 * length) / length;
      return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio, z: a.z + (b.z - a.z) * ratio };
    });
  // 在生成任何盖片前先固定分组，后续新增的 seam-cover 不参与配对。
  const coverGroups = new Map<string, Map<string, Face[]>>();
  for (const face of faces) {
    const key = `${face.moduleId}:${face.type}`;
    if (!coverGroups.has(key)) coverGroups.set(key, new Map());
    const group = coverGroups.get(key)!;
    const laneKey = `${face.laneIndex ?? ""}:${face.wallSide || ""}`;
    if (!group.has(laneKey)) group.set(laneKey, []);
    group.get(laneKey)!.push(face);
  }
  const facesAtEdges = (type: string, moduleId: string, port: string) => {
    const groups = coverGroups.get(`${moduleId}:${type}`) || new Map<string, Face[]>();
    return [...groups.values()].map((group) => (port === "inlet" ? group[0]! : group.at(-1)!));
  };
  const edgeCenter = (face: Face, port: string) => midpoint(...(edgePairs(face, port)[0] as [Point, Point]));

  for (const connection of connectedConnections) {
    const fromPort = connection.fromPort || "outlet";
    const toPort = connection.toPort || "inlet";
    const isJump =
      [connection.from, connection.to].some((id) => moduleById.get(id)?.databaseShape?.kind === "single-side-jump");

    const relevantFaces = (moduleId: string, port: string, type: string) => {
      let list = facesAtEdges(type, moduleId, port);
      const module = moduleById.get(moduleId)!;
      if (!isJump || port !== "outlet" || !module) return list;
      const heading = (module.outlet.heading * Math.PI) / 180;
      list = list.filter((face) => {
        const center = edgeCenter(face, port);
        return Math.abs((center.x - module.outlet.x) * Math.cos(heading) + (center.y - module.outlet.y) * Math.sin(heading)) < 0.001;
      });
      return list;
    };

    const addCovers = (type: string, coverType: string, layer: number) => {
      const fromList = relevantFaces(connection.from, fromPort, type);
      const toList = relevantFaces(connection.to, toPort, type).slice();
      const toCenters = toList.map((face) => edgeCenter(face, toPort));
      for (const fromFace of fromList) {
        if (!toList.length) break;
        const center = edgeCenter(fromFace, fromPort);
        let nearest = 0;
        let nearestDistance = distance(center, toCenters[0]!);
        for (let index = 1; index < toList.length; index++) {
          const value = distance(center, toCenters[index]!);
          if (value < nearestDistance) {
            nearestDistance = value;
            nearest = index;
          }
        }
        if (isJump && nearestDistance > 1) continue;
        const toFace = toList.splice(nearest, 1)[0]!;
        toCenters.splice(nearest, 1);
        if (type === "base" || type === "underside") {
          const fromEdge = edgePairs(fromFace, fromPort);
          const toEdge = edgePairs(toFace, toPort);
          const same = Math.max(distance(fromEdge[0]![0]!, toEdge[0]![0]!), distance(fromEdge[0]![1]!, toEdge[0]![1]!));
          const crossed = Math.max(distance(fromEdge[0]![0]!, toEdge[0]![1]!), distance(fromEdge[0]![1]!, toEdge[0]![0]!));
          if (Math.min(same, crossed) > 1) continue;
        }
        let [a, b] = [shortenedEdge(fromFace, fromPort), shortenedEdge(toFace, toPort)];
        if (distance(a[0]!, b[1]!) + distance(a[1]!, b[0]!) < distance(a[0]!, b[0]!) + distance(a[1]!, b[1]!)) {
          b = [b[1]!, b[0]!];
        }
        faces.push({
          type: coverType,
          moduleId: connection.to,
          fromModuleId: connection.from,
          toModuleId: connection.to,
          laneIndex: toFace.laneIndex,
          wallSide: toFace.wallSide,
          paintLayer: layer,
          points: [a[0]!, b[0]!, b[1]!, a[1]!],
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

  for (const module of visual.modules) {
    if (!drawn.has(module.id)) continue;
    const def = moduleDefs[module.catalogId] as any;
    const shape = def?.databaseShape;
    const ramp = rampVisualFor(shape, module.inlet.z);
    if (!shape || (!shape.closedMesh && shape.kind !== "cliff" && !ramp && !def.label?.includes("马鞍"))) continue;
    const unitsPerMm = Number(def.physical?.unitsPerMm) || 1;
    const shell = (Number(shape.shellThickness) || 5) * unitsPerMm;
    const fallbackZ = (module.visualBank ? module.visualBank.baseZ : module.inlet.z - (shape.originZ || 0) * unitsPerMm) - shell;
    const lowerCap = (point: Point): Point => (shape.intentionalClearance || module.visualBank ? { ...point, z: point.z - shell } : { ...point, z: fallbackZ });
    const perLane =
      shape.kind === "cliff" || shape.kind === "single-side-jump" || ramp
        ? meshesByModuleSorted(module.id)
        : null;

    // 跳台类零件的断口两端补落地垂直切面，让两条坡顶视觉上正对；不生成门形支柱。
    if (ramp) {
      const toGround = (point: Point): Point => ({ ...point, z: ramp.groundZ });
      for (const cap of ramp.caps) {
        const rampMesh = perLane?.find((mesh: Mesh) => mesh.laneIndex === cap.laneIndex);
        if (!rampMesh) continue;
        const left = rampMesh.left.at(cap.index)!;
        const right = rampMesh.right.at(cap.index)!;
        faces.push({
          type: "end-cap",
          moduleId: module.id,
          portName: cap.port,
          laneIndex: rampMesh.laneIndex,
          points: [left, right, toGround(right), toGround(left)],
          color: "#9AA5A8",
        });
      }
      continue;
    }
    for (const port of ["inlet", "outlet"]) {
      const portKey = `${module.id}:${port}`;
      if (connectedPorts.has(portKey) || visuallyJoinedCliffPorts.has(portKey)) continue;
      if (shape.kind === "single-side-jump" && port === "outlet") {
        const angle = (module.outlet.heading * Math.PI) / 180;
        const forward = { x: Math.cos(angle), y: Math.sin(angle) };
        for (const mesh of perLane || []) {
          const left = mesh.left.at(-1)!;
          const right = mesh.right.at(-1)!;
          const center = midpoint(left, right);
          const projection = (center.x - module.outlet.x) * forward.x + (center.y - module.outlet.y) * forward.y;
          if (Math.abs(projection) > 0.001) continue;
          faces.push({
            type: "end-cap",
            moduleId: module.id,
            portName: port,
            laneIndex: mesh.laneIndex,
            points: [left, right, lowerCap(right), lowerCap(left)],
            color: "#9AA5A8",
          });
        }
      } else {
        const index = port === "inlet" ? 0 : -1;
        const first = (perLane?.[0]?.left.at(index) ?? module.boundaries[0]?.at(index)) as Point | undefined;
        const last = (perLane?.at(-1)?.right.at(index) ?? module.boundaries.at(-1)?.at(index)) as Point | undefined;
        if (!first || !last) continue;
        faces.push({
          type: "end-cap",
          moduleId: module.id,
          portName: port,
          points: [first, last, lowerCap(last), lowerCap(first)],
          color: "#9AA5A8",
        });
      }
    }
  }

  for (const module of visual.modules) {
    if (!drawn.has(module.id)) continue;
    const def = moduleDefs[module.catalogId] as any;
    if (def?.family !== "ramp") continue;
    const meshes = solidMeshesByModule.get(module.id) || [];
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      labels.push({
        moduleId: module.id,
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

  const labelIds = new Set(difficultyLabelModules(layout, moduleDefs).map((module: Module) => module.id));
  for (const module of visual.modules) {
    if (!drawn.has(module.id) || !labelIds.has(module.id)) continue;
    const meshes = solidMeshesByModule.get(module.id) || [];
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      difficultyLabels.push({
        moduleId: module.id,
        text: difficultyLabelText(layout, module, moduleDefs),
        point: point[Math.floor(point.length / 2)],
      });
    }
  }

  for (const connection of connectedConnections) {
    const port = connection.toPort || "inlet";
    const index = port === "inlet" ? 0 : -1;
    for (const mesh of solidMeshes) {
      if (mesh.moduleId !== connection.to) continue;
      const left = mesh.left.at(index)!;
      const right = mesh.right.at(index)!;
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
  for (const module of visual.modules) {
    if (drawn.has(module.id) && module.databaseShape?.kind === "cliff") cliffCandidates.push(module.inlet, module.outlet);
  }
  const dropHandled = new Set<string>();
  for (const cut of cliffCandidates) {
    if (!cut) continue;
    for (const module of visual.modules) {
      if (!drawn.has(module.id)) continue;
      for (const port of ["inlet", "outlet"]) {
        const point = module[port];
        const key = `${module.id}:${port}`;
        if (!point || distance(point, cut) >= 0.01 || point.z <= cut.z + 1 || dropHandled.has(key)) continue;
        dropHandled.add(key);
        const meshes = meshesByModuleSorted(module.id);
        if (!meshes.length) continue;
        const index = port === "inlet" ? 0 : -1;
        const upperLeft = meshes[0]!.left.at(index)!;
        const upperRight = meshes.at(-1)!.right.at(index)!;
        const edge = [clone(upperLeft), clone(upperRight)];
        faces.push({
          type: "drop-face",
          moduleId: module.id,
          points: [...edge, { ...clone(upperRight), z: cut.z }, { ...clone(upperLeft), z: cut.z }],
          color: "rgba(201,71,76,0.55)",
          paintLayer: 0,
          strokeEdges: [true, true, true, true],
        });
        lines.push({ type: "rail", moduleId: module.id, color: "#F08A8E", points: edge, depthBias: 0.5 });
      }
    }
  }

  const rainbowTilt = layout.modules.find((module) => moduleDefs[module.catalogId]?.databaseShape?.rainbowRoundedTiltDeg);
  const curveModule = layout.modules.find((module) => isAngleCurveCatalogId(module.catalogId));
  const bankStraight = layout.modules.find((module) => /^bank-straight-(20|30|45|60)$/.test(module.catalogId));
  const family = angleFamilyFromCatalogId(curveModule?.catalogId ?? "");
  const matchingBank = bankStraight?.catalogId === `bank-straight-${family}`
    ? bankStraight
    : layout.modules.find((module) => [3, 5].includes(Number(family)) && module.catalogId === angleSlopeCatalogId(Number(family), 5));
  const pairing = layout.modules.length === 2 && curveModule && matchingBank
    ? layout.connections.find(
        (connection) => connection.connected && [connection.from, connection.to].includes(curveModule.id) && [connection.from, connection.to].includes(matchingBank.id),
      )
    : null;
  const curvePort = pairing ? (pairing.from === curveModule!.id ? pairing.fromPort || "outlet" : pairing.toPort || "inlet") : null;
  const entry = curvePort ? (curveModule![curvePort] as Point) : null;
  const exit = curvePort ? (curveModule![curvePort === "inlet" ? "outlet" : "inlet"] as Point) : null;
  const bankAngle = matchingBank ? (matchingBank.pose.angle * Math.PI) / 180 : 0;
  const reversed =
    entry && exit && (exit.x - entry.x) * -Math.sin(bankAngle) + (exit.y - entry.y) * Math.cos(bankAngle) < -1e-6;
  const tiltBase = matchingBank?.catalogId.startsWith("bank-straight-") ? Math.PI / 6 : -0.42 * Math.PI;
  const previewYaw = reversed ? Math.PI - 2 * bankAngle - tiltBase : undefined;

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
    hiddenAfterUnknownIds: unmodeledIndex < 0 ? [] : layout.modules.slice(unmodeledIndex + 1).map((module) => module.id),
    visualSupportsOnly: true,
  } as unknown as KLVisualScene;
}
