/**
 * buildTrackVisualScene 使用的视觉布局辅助。
 * 包含横坡弯道重新求解、端口缝旋转对齐、断崖掉落端口与跨层交叉区检测。
 */
import type { KLCatalogDef, KLConnection } from "./types";
import { catalog } from "./catalog";
import { solveTrackLayoutTS } from "./geometry";
import { roadPrintLabelsFor } from "./road-print";
import {
  angleFamilyFromCatalogId,
  isAngleBankCatalogId,
  isAngleCurveCatalogId,
  isAngleSlopeCatalogId,
} from "./runtime";

type Point = any;
type Module = any;
type Mesh = any;
const PORT_NAMES = ["inlet", "outlet"] as const;
const MESH_SIDES = ["left", "right"] as const;
const CROSSING_CATALOG_IDS = new Set(["rainbow-changer", "crossover"]);

const BANK_BASE: Record<string, string> = {
  "bank-straight-20": "straight-full",
  "bank-straight-30": "straight-half",
  "bank-straight-45": "straight-half",
  "bank-curve-20": "curve-45",
  "bank-curve-30": "curve-90",
  "bank-curve-45": "curve-90",
  "bank-straight-60": "straight-half",
  "bank-curve-60": "curve-90",
};
const BANK_BASE_5: Record<string, string> = {
  "bank-straight-20": "straight-half",
  "bank-curve-20": "curve-90",
};

const clonePoint = (point: Point) => (point ? { ...point } : point);
const translatePoint = (point: Point, dx: number, dy: number): Point => ({ ...point, x: point.x + dx, y: point.y + dy });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const distance2 = (a: Point, b: Point) => {
  // 端口可能来自损坏的导入数据；缺坐标时按无穷远处理，
  // 避免多起点挑选锚点时读 .x/.y 抛错或把坏起点选成锚点。
  if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y)
    || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const distance2Sq = (a: Point, b: Point) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
};
const cross3 = (a: Point, b: Point) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const rotateAxis = (point: Point, transform: Point) => {
  const axis = transform.axis;
  const cosine = transform.cosine;
  const sine = transform.sine;
  const dot = point.x * axis.x + point.y * axis.y + point.z * axis.z;
  const rotatedX = axis.y * point.z - axis.z * point.y;
  const rotatedY = axis.z * point.x - axis.x * point.z;
  const rotatedZ = axis.x * point.y - axis.y * point.x;
  const inverseCosine = 1 - cosine;
  return {
    x: point.x * cosine + rotatedX * sine + axis.x * dot * inverseCosine,
    y: point.y * cosine + rotatedY * sine + axis.y * dot * inverseCosine,
    z: point.z * cosine + rotatedZ * sine + axis.z * dot * inverseCosine,
  };
};
const angleDelta = (deg: number) => ((deg % 360) + 540) % 360 - 180;

/** 沿端口追踪模块链：从锚点端口沿连接追踪一串模块 */
function chainFromPort(layout: any, connections: any[], anchor: { module: Module; port: string }, sharedModuleMap?: Map<string, Module>, excluded?: any) {
  const chain: Array<{ module: Module; entry: string }> = [];
  const visited = new Set<string>();
  let moduleById = sharedModuleMap;
  if (!moduleById) {
    moduleById = new Map<string, Module>();
    const sourceModules = layout.modules || [];
    for (let moduleIndex = 0; moduleIndex < sourceModules.length; moduleIndex++) {
      const item = sourceModules[moduleIndex]!;
      moduleById.set(item.id, item);
    }
  }
  const connectionsByEndpoint = new Map<string, any[]>();
  for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
    const item = connections[connectionIndex]!;
    if (item === excluded) continue;
    const fromPort = item.fromPort || "outlet";
    const toPort = item.toPort || "inlet";
    const fromKey = `${item.from}:${fromPort}`;
    const toKey = `${item.to}:${toPort}`;
    const fromBucket = connectionsByEndpoint.get(fromKey);
    if (fromBucket) fromBucket.push(item);
    else connectionsByEndpoint.set(fromKey, [item]);
    const toBucket = connectionsByEndpoint.get(toKey);
    if (toBucket) toBucket.push(item);
    else connectionsByEndpoint.set(toKey, [item]);
  }
  let piece = anchor.module;
  let port = anchor.port;

  while (piece && !visited.has(piece.id)) {
    visited.add(piece.id);
    chain.push({ module: piece, entry: port });
    const opposite = port === "inlet" ? "outlet" : "inlet";
    const nextIdKey = `${piece.id}:${opposite}`;
    const connection = connectionsByEndpoint.get(nextIdKey)?.[0];
    if (!connection) break;
    const connectionStartsAtPiece = connection.from === piece.id;
    const nextId = connectionStartsAtPiece ? connection.to : connection.from;
    port = connectionStartsAtPiece ? connection.toPort || "inlet" : connection.fromPort || "outlet";
    piece = moduleById.get(nextId)!;
  }

  const lengths: number[] = new Array(chain.length);
  let total = 0;
  for (let chainIndex = 0; chainIndex < chain.length; chainIndex++) {
    const centerline = chain[chainIndex]!.module.centerline || [];
    let length = 0;
    for (let index = 1; index < centerline.length; index++) {
      const point = centerline[index]!;
      const previous = centerline[index - 1]!;
      length += Math.hypot(point.x - previous.x, point.y - previous.y);
    }
    const bounded = Math.max(length, 1e-6);
    lengths[chainIndex] = bounded;
    total += bounded;
  }
  return { chain, lengths, total };
}

/** 整体旋转平移模块链：把一串模块整体旋转、平移到目标端口 */
function alignChain(layout: any, anchor: { module: Module; port: string }, target: { module: Module; port: string }, chain: Array<{ module: Module; entry: string }>, lengths: number[], total: number) {
  const seen = new Set<Point>();
  const meshesByModule = new Map<string, any[]>();
  for (let meshIndex = 0; meshIndex < layout.meshes.length; meshIndex++) {
    const mesh = layout.meshes[meshIndex]!;
    let bucket = meshesByModule.get(mesh.moduleId);
    if (!bucket) meshesByModule.set(mesh.moduleId, (bucket = []));
    bucket.push(mesh);
  }
  const emptyMeshes: any[] = [];
  const from = anchor.module[anchor.port];
  const to = target.module[target.port];
  const delta = angleDelta(to.heading + (anchor.port === target.port ? 180 : 0) - from.heading);
  const radians = Math.PI / 180;
  const rotateFromInlet = anchor.port === "inlet";

  const rotateList = (list: Point[]) => {
    if (!Array.isArray(list)) return;
    const count = list.length;
    const divisor = count > 1 ? count - 1 : 1;
    for (let index = 0; index < count; index++) {
      const point = list[index]!;
      if (!point || seen.has(point)) continue;
      seen.add(point);
      const t = count > 1 ? index / divisor : 0;
      const angle = delta * (rotateFromInlet ? 1 - t : t) * radians;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const x = point.x - from.x;
      const y = point.y - from.y;
      point.x = from.x + x * cosine - y * sine;
      point.y = from.y + x * sine + y * cosine;
    }
  };

  if (Math.abs(delta) > 1e-9) {
    rotateList(anchor.module.centerline);
    const anchorBoundaries = anchor.module.boundaries || [];
    for (let boundaryIndex = 0; boundaryIndex < anchorBoundaries.length; boundaryIndex++) rotateList(anchorBoundaries[boundaryIndex]!);
    const anchorMeshes = meshesByModule.get(anchor.module.id) ?? emptyMeshes;
    for (let meshIndex = 0; meshIndex < anchorMeshes.length; meshIndex++) {
      const mesh = anchorMeshes[meshIndex]!;
      rotateList(mesh.left);
      rotateList(mesh.right);
      rotateList(mesh.points);
    }
    from.heading += delta;
    seen.clear();
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let travelled = 0;

  for (let index = 0; index < chain.length; index++) {
    const { module: item, entry } = chain[index]!;
    const length = lengths[index]!;
    const moved = new Set<Point>();
    const shiftFromInlet = entry === "inlet";
    const factor = (t: number) => 1 - (travelled + (shiftFromInlet ? t : 1 - t) * length) / total;
    const shift = (point: Point, t: number) => {
      if (!point || moved.has(point)) return;
      moved.add(point);
      const ratio = factor(t);
      point.x += dx * ratio;
      point.y += dy * ratio;
    };
    const shiftList = (list: Point[]) => {
      if (!Array.isArray(list)) return;
      const count = list.length;
      const divisor = count > 1 ? count - 1 : 1;
      for (let i = 0; i < count; i++) {
        const point = list[i]!;
        if (!point || moved.has(point)) continue;
        moved.add(point);
        const t = count > 1 ? i / divisor : 0;
        const ratio = factor(t);
        point.x += dx * ratio;
        point.y += dy * ratio;
      }
    };
    shiftList(item.centerline);
    const itemBoundaries = item.boundaries || [];
    for (let boundaryIndex = 0; boundaryIndex < itemBoundaries.length; boundaryIndex++) shiftList(itemBoundaries[boundaryIndex]!);
    const itemMeshes = meshesByModule.get(item.id) ?? emptyMeshes;
    for (let meshIndex = 0; meshIndex < itemMeshes.length; meshIndex++) {
      const mesh = itemMeshes[meshIndex]!;
      shiftList(mesh.left);
      shiftList(mesh.right);
      shiftList(mesh.points);
    }
    shift(item.inlet, 0);
    shift(item.outlet, 1);
    if (item.pose) {
      const ratio = factor(0.5);
      item.pose = { ...item.pose, x: item.pose.x + dx * ratio, y: item.pose.y + dy * ratio };
    }
    delete item.aabb;
    item.aabb = boundsOf(item);
    travelled += length;
  }

  to.x = from.x;
  to.y = from.y;
}

function boundsOf(module: Module) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const boundaries = module.boundaries || [];
  for (let boundaryIndex = 0; boundaryIndex < boundaries.length; boundaryIndex++) {
    const boundary = boundaries[boundaryIndex]!;
    for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) {
      const point = boundary[pointIndex]!;
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
  }
  return { minX, maxX, minY, maxY };
}

/** 横坡件换基础件后重求 2D 平面：横坡件换成基础件后重新求 2D 平面 */
function buildFlatLayout(layout: any) {
  const laneCount = layout.lanes?.length || 5;
  let hasBank = false;
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const catalogId = layout.modules[moduleIndex]!.catalogId;
    if (BANK_BASE[catalogId] || BANK_BASE_5[catalogId]) {
      hasBank = true;
      break;
    }
  }
  if (!hasBank) {
    const clonedModules = new Array<Module>(layout.modules.length);
    for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
      const module = layout.modules[moduleIndex]!;
      const centerline = new Array<Point>(module.centerline.length);
      for (let pointIndex = 0; pointIndex < module.centerline.length; pointIndex++) centerline[pointIndex] = clonePoint(module.centerline[pointIndex]!);
      const boundaries = new Array<Point[]>(module.boundaries.length);
      for (let boundaryIndex = 0; boundaryIndex < module.boundaries.length; boundaryIndex++) {
        const boundary = module.boundaries[boundaryIndex]!;
        const mapped = new Array<Point>(boundary.length);
        for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = clonePoint(boundary[pointIndex]!);
        boundaries[boundaryIndex] = mapped;
      }
      clonedModules[moduleIndex] = {
        ...module,
        inlet: clonePoint(module.inlet),
        outlet: clonePoint(module.outlet),
        centerline,
        boundaries,
        aabb: module.aabb ? { ...module.aabb } : undefined,
      };
    }
    const clonedMeshes = new Array<Mesh>(layout.meshes.length);
    for (let meshIndex = 0; meshIndex < layout.meshes.length; meshIndex++) {
      const mesh = layout.meshes[meshIndex]!;
      const left = new Array<Point>(mesh.left.length);
      for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = clonePoint(mesh.left[pointIndex]!);
      const right = new Array<Point>(mesh.right.length);
      for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = clonePoint(mesh.right[pointIndex]!);
      const points = mesh.points || [];
      const mappedPoints = new Array<Point>(points.length);
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = clonePoint(points[pointIndex]!);
      clonedMeshes[meshIndex] = { ...mesh, left, right, points: mappedPoints };
    }
    return {
      modules: clonedModules,
      meshes: clonedMeshes,
    };
  }

  const moduleMap = new Map<string, Module>();
  const sourceModules = layout.modules as Module[];
  for (let moduleIndex = 0; moduleIndex < sourceModules.length; moduleIndex++) {
    const module = sourceModules[moduleIndex]!;
    const centerline = new Array<Point>(module.centerline.length);
    for (let pointIndex = 0; pointIndex < module.centerline.length; pointIndex++) centerline[pointIndex] = clonePoint(module.centerline[pointIndex]!);
    const boundaries = new Array<Point[]>(module.boundaries.length);
    for (let boundaryIndex = 0; boundaryIndex < module.boundaries.length; boundaryIndex++) {
      const boundary = module.boundaries[boundaryIndex]!;
      const mapped = new Array<Point>(boundary.length);
      for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = clonePoint(boundary[pointIndex]!);
      boundaries[boundaryIndex] = mapped;
    }
    moduleMap.set(module.id, {
      ...module,
      inlet: clonePoint(module.inlet),
      outlet: clonePoint(module.outlet),
      centerline,
      boundaries,
      aabb: module.aabb ? { ...module.aabb } : undefined,
    });
  }
  // 单次遍历把每个 mesh 归到所属模块，避免按模块重复过滤全部 mesh（O(模块×网格数)）。
  const meshMap = new Map<string, Mesh[]>();
  for (let pieceIndex = 0; pieceIndex < layout.modules.length; pieceIndex++) meshMap.set(layout.modules[pieceIndex]!.id, []);
  for (let meshIndex = 0; meshIndex < layout.meshes.length; meshIndex++) {
    const mesh = layout.meshes[meshIndex]!;
    const list = meshMap.get(mesh.moduleId);
    if (list) {
      const left = new Array<Point>(mesh.left.length);
      for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = clonePoint(mesh.left[pointIndex]!);
      const right = new Array<Point>(mesh.right.length);
      for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = clonePoint(mesh.right[pointIndex]!);
      const points = mesh.points || [];
      const mappedPoints = new Array<Point>(points.length);
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = clonePoint(points[pointIndex]!);
      list.push({ ...mesh, left, right, points: mappedPoints });
    }
  }

  for (let pieceIndex = 0; pieceIndex < layout.modules.length; pieceIndex++) {
    const piece = layout.modules[pieceIndex]!;
    const replacement = (laneCount === 5 && BANK_BASE_5[piece.catalogId]) || BANK_BASE[piece.catalogId];
    if (!replacement || !moduleMap.has(piece.id)) continue;
    const solved = solveTrackLayoutTS({
      laneCount,
      layoutMode: "spatial",
      modules: [
        {
          id: piece.id,
          catalogId: replacement,
          x: piece.pose.x,
          y: piece.pose.y,
          rotation: piece.pose.angle,
          mirrored: piece.mirrored,
        },
      ],
    });
    const copyXY = (point: Point, source: Point) => ({ ...point, x: source.x, y: source.y });
    const current = moduleMap.get(piece.id)!;
    const solvedModule = solved.modules[0]!;
    const meshes = meshMap.get(piece.id)!;
    const centerline = new Array<Point>(current.centerline.length);
    for (let pointIndex = 0; pointIndex < current.centerline.length; pointIndex++) {
      centerline[pointIndex] = copyXY(current.centerline[pointIndex]!, solvedModule.centerline[pointIndex]!);
    }
    const boundaries = new Array<Point[]>(current.boundaries.length);
    for (let boundaryIndex = 0; boundaryIndex < current.boundaries.length; boundaryIndex++) {
      const boundary = current.boundaries[boundaryIndex]!;
      const mapped = new Array<Point>(boundary.length);
      for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) {
        mapped[pointIndex] = copyXY(boundary[pointIndex]!, solvedModule.boundaries[boundaryIndex]?.[pointIndex] ?? boundary[pointIndex]!);
      }
      boundaries[boundaryIndex] = mapped;
    }
    moduleMap.set(piece.id, {
      ...current,
      inlet: copyXY(current.inlet, solvedModule.inlet),
      outlet: copyXY(current.outlet, solvedModule.outlet),
      centerline,
      boundaries,
      aabb: solvedModule.aabb,
    });
    const correctedMeshes = new Array<Mesh>(meshes.length);
    for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
      const mesh = meshes[meshIndex]!;
      const solvedMesh = solved.meshes[meshIndex];
      const left = new Array<Point>(mesh.left.length);
      for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) {
        left[pointIndex] = copyXY(mesh.left[pointIndex]!, solvedMesh?.left[pointIndex] ?? mesh.left[pointIndex]!);
      }
      const right = new Array<Point>(mesh.right.length);
      for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) {
        right[pointIndex] = copyXY(mesh.right[pointIndex]!, solvedMesh?.right[pointIndex] ?? mesh.right[pointIndex]!);
      }
      const points = mesh.points || [];
      const mappedPoints = new Array<Point>(points.length);
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
        mappedPoints[pointIndex] = copyXY(points[pointIndex]!, solvedMesh?.points?.[pointIndex] ?? points[pointIndex]!);
      }
      correctedMeshes[meshIndex] = { ...mesh, left, right, points: mappedPoints };
    }
    meshMap.set(piece.id, correctedMeshes);
  }

  const adjacency = new Map<string, any[]>();
  for (let pieceIndex = 0; pieceIndex < layout.modules.length; pieceIndex++) adjacency.set(layout.modules[pieceIndex]!.id, []);
  for (let connectionIndex = 0; connectionIndex < layout.connections.length; connectionIndex++) {
    const connection = layout.connections[connectionIndex]!;
    if (!connection.connected) continue;
    const ownPort = connection.fromPort || "outlet";
    const otherPort = connection.toPort || "inlet";
    adjacency.get(connection.from)?.push({ id: connection.to, ownPort, otherPort });
    adjacency.get(connection.to)?.push({ id: connection.from, ownPort: otherPort, otherPort: ownPort });
  }

  for (let pieceIndex = 0; pieceIndex < layout.modules.length; pieceIndex++) {
    const piece = layout.modules[pieceIndex]!;
    if (piece.databaseShape?.kind !== "cliff") continue;
    for (let portIndex = 0; portIndex < PORT_NAMES.length; portIndex++) {
      const port = PORT_NAMES[portIndex]!;
      const portPoint = piece[port];
      if (!portPoint) continue;
      for (let otherIndex = 0; otherIndex < layout.modules.length; otherIndex++) {
        const other = layout.modules[otherIndex]!;
        if (other.id === piece.id) continue;
        for (let otherPortIndex = 0; otherPortIndex < PORT_NAMES.length; otherPortIndex++) {
          const otherPort = PORT_NAMES[otherPortIndex]!;
          const otherPoint = other[otherPort];
          if (!otherPoint || distance2Sq(portPoint, otherPoint) > 1e-6) continue;
          const ownEdges = adjacency.get(piece.id)!;
          let alreadyLinked = false;
          for (let edgeIndex = 0; edgeIndex < ownEdges.length; edgeIndex++) {
            const edge = ownEdges[edgeIndex]!;
            if (edge.id === other.id && edge.ownPort === port) {
              alreadyLinked = true;
              break;
            }
          }
          if (!alreadyLinked) {
            adjacency.get(piece.id)!.push({ id: other.id, ownPort: port, otherPort });
            adjacency.get(other.id)!.push({ id: piece.id, ownPort: otherPort, otherPort: port });
          }
        }
      }
    }
  }

  const visited = new Set<string>();
  for (let pieceIndex = 0; pieceIndex < layout.modules.length; pieceIndex++) {
    const piece = layout.modules[pieceIndex]!;
    if (visited.has(piece.id)) continue;
    visited.add(piece.id);
    const queue = [piece.id];
    for (let index = 0; index < queue.length; index++) {
      const current = moduleMap.get(queue[index]!)!;
      const links = adjacency.get(queue[index]!);
      if (!links) continue;
      for (let linkIndex = 0; linkIndex < links.length; linkIndex++) {
        const link = links[linkIndex]!;
        if (visited.has(link.id)) continue;
        visited.add(link.id);
        queue.push(link.id);
        const neighbor = moduleMap.get(link.id)!;
        const dx = current[link.ownPort].x - neighbor[link.otherPort].x;
        const dy = current[link.ownPort].y - neighbor[link.otherPort].y;
        if (Math.abs(dx) + Math.abs(dy) < 1e-9) continue;
        const translatedCenterline = new Array<Point>(neighbor.centerline.length);
        for (let pointIndex = 0; pointIndex < neighbor.centerline.length; pointIndex++) {
          translatedCenterline[pointIndex] = translatePoint(neighbor.centerline[pointIndex]!, dx, dy);
        }
        const translatedBoundaries = new Array<Point[]>(neighbor.boundaries.length);
        for (let boundaryIndex = 0; boundaryIndex < neighbor.boundaries.length; boundaryIndex++) {
          const boundary = neighbor.boundaries[boundaryIndex]!;
          const mapped = new Array<Point>(boundary.length);
          for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = translatePoint(boundary[pointIndex]!, dx, dy);
          translatedBoundaries[boundaryIndex] = mapped;
        }
        const updated = {
          ...neighbor,
          pose: translatePoint(neighbor.pose, dx, dy),
          inlet: translatePoint(neighbor.inlet, dx, dy),
          outlet: translatePoint(neighbor.outlet, dx, dy),
          centerline: translatedCenterline,
          boundaries: translatedBoundaries,
          aabb: neighbor.aabb
            ? {
                ...neighbor.aabb,
                minX: neighbor.aabb.minX + dx,
                maxX: neighbor.aabb.maxX + dx,
                minY: neighbor.aabb.minY + dy,
                maxY: neighbor.aabb.maxY + dy,
              }
            : neighbor.aabb,
        };
        moduleMap.set(link.id, updated);
        const sourceMeshes = meshMap.get(link.id)!;
        const translatedMeshes = new Array<Mesh>(sourceMeshes.length);
        for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
          const mesh = sourceMeshes[meshIndex]!;
          const left = new Array<Point>(mesh.left.length);
          for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = translatePoint(mesh.left[pointIndex]!, dx, dy);
          const right = new Array<Point>(mesh.right.length);
          for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = translatePoint(mesh.right[pointIndex]!, dx, dy);
          const points = mesh.points || [];
          const mappedPoints = new Array<Point>(points.length);
          for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = translatePoint(points[pointIndex]!, dx, dy);
          translatedMeshes[meshIndex] = { ...mesh, left, right, points: mappedPoints };
        }
        meshMap.set(link.id, translatedMeshes);
      }
    }
  }

  const clonedModules = new Array<Module>(layout.modules.length);
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const value = moduleMap.get(layout.modules[moduleIndex]!.id)!;
    const centerline = new Array<Point>(value.centerline.length);
    for (let pointIndex = 0; pointIndex < value.centerline.length; pointIndex++) centerline[pointIndex] = clonePoint(value.centerline[pointIndex]!);
    const boundaries = new Array<Point[]>(value.boundaries.length);
    for (let boundaryIndex = 0; boundaryIndex < value.boundaries.length; boundaryIndex++) {
      const boundary = value.boundaries[boundaryIndex]!;
      const mapped = new Array<Point>(boundary.length);
      for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = clonePoint(boundary[pointIndex]!);
      boundaries[boundaryIndex] = mapped;
    }
    clonedModules[moduleIndex] = {
      ...value,
      inlet: clonePoint(value.inlet),
      outlet: clonePoint(value.outlet),
      centerline,
      boundaries,
      aabb: value.aabb ? { ...value.aabb } : undefined,
    };
  }
  const clonedMeshes: Mesh[] = [];
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const module = layout.modules[moduleIndex]!;
    const moduleMeshes = meshMap.get(module.id)!;
    for (let meshIndex = 0; meshIndex < moduleMeshes.length; meshIndex++) {
      const mesh = moduleMeshes[meshIndex]!;
      const left = new Array<Point>(mesh.left.length);
      for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = clonePoint(mesh.left[pointIndex]!);
      const right = new Array<Point>(mesh.right.length);
      for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = clonePoint(mesh.right[pointIndex]!);
      const points = mesh.points || [];
      const mappedPoints = new Array<Point>(points.length);
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = clonePoint(points[pointIndex]!);
      clonedMeshes.push({ ...mesh, left, right, points: mappedPoints });
    }
  }
  const result = {
    modules: clonedModules,
    meshes: clonedMeshes,
  };
  const moduleOrder = new Map<string, number>();
  for (let index = 0; index < layout.modules.length; index++) {
    moduleOrder.set(layout.modules[index]!.id, index);
  }
  const connected: KLConnection[] = [];
  const sourceConnections = layout.connections as KLConnection[];
  for (let connectionIndex = 0; connectionIndex < sourceConnections.length; connectionIndex++) {
    const connection = sourceConnections[connectionIndex]!;
    if (connection.connected) connected.push(connection);
  }
  const moduleById = new Map<string, Module>();
  for (let moduleIndex = 0; moduleIndex < result.modules.length; moduleIndex++) {
    const module = result.modules[moduleIndex]!;
    moduleById.set(module.id, module);
  }
  for (let connectionIndex = 0; connectionIndex < connected.length; connectionIndex++) {
    const connection = connected[connectionIndex]!;
    const anchor = {
      module: moduleById.get(connection.from)!,
      port: connection.fromPort || "outlet",
    };
    const target = {
      module: moduleById.get(connection.to)!,
      port: connection.toPort || "inlet",
    };
    if (!anchor.module || !target.module) continue;
    const headingDifference = angleDelta(
      target.module[target.port].heading + (anchor.port === target.port ? 180 : 0) - anchor.module[anchor.port].heading,
    );
    if (distance(anchor.module[anchor.port], target.module[target.port]) < 1e-9 && Math.abs(headingDifference) < 1e-9) continue;
    const fromIsEarlier = (moduleOrder.get(anchor.module.id) ?? 0) >= (moduleOrder.get(target.module.id) ?? 0);
    const first = fromIsEarlier ? anchor : target;
    const second = fromIsEarlier ? target : anchor;
    const chainInfo = chainFromPort(result, connected, first, moduleById, connection);
    alignChain(result, first, second, chainInfo.chain, chainInfo.lengths, chainInfo.total);
  }
  return result;
}

/** 起跑/跳台模块的 A/B 标注文字：起跑/跳台模块的 A/B 路面标注文字 */
export function difficultyLabelText(layout: any, module: Module, defs: Record<string, KLCatalogDef> = catalog): string | undefined {
  const labels = roadPrintLabelsFor(module.catalogId);
  if (!labels?.length) return defs[module.catalogId]?.label;
  const moduleMap = new Map<string, Module>();
  // 标注布局数据可能损坏；非数组容器按空处理，空项跳过，避免读 .id/.connected 抛错。
  const layoutModules = Array.isArray(layout.modules) ? layout.modules : [];
  for (let index = 0; index < layoutModules.length; index++) {
    const item = layoutModules[index]!;
    if (!item || typeof item !== "object") continue;
    moduleMap.set(item.id, item);
  }
  const startLetter = labels.some(([text]: [string, number]) => text === "A") ? "A" : "B";
  const letterMap = new Map<string, string>();
  const adjacency = new Map<string, any[]>();
  for (let index = 0; index < layoutModules.length; index++) {
    const item = layoutModules[index]!;
    if (!item || typeof item !== "object") continue;
    adjacency.set(item.id, []);
  }
  const layoutConnections = Array.isArray(layout.connections) ? layout.connections : [];
  for (let index = 0; index < layoutConnections.length; index++) {
    const connection = layoutConnections[index]!;
    if (!connection || typeof connection !== "object" || !connection.connected) continue;
    adjacency.get(connection.from)?.push(connection.to);
    adjacency.get(connection.to)?.push(connection.from);
  }

  // 早期实现假设整条赛道只有一个起点；实际用户赛道可能有多个起跑模块。
  // 多起点时从当前 A/B 模块所在连通分量里找最近起点，找不到就从模块自身开始，
  // 这样每个 A/B 模块仍能按相邻同类型模块交替得到 A/B 标注。
  const connectedIds = new Set<string>();
  const componentQueue = [module.id];
  for (let cursor = 0; cursor < componentQueue.length; cursor++) {
    const id = componentQueue[cursor]!;
    if (connectedIds.has(id)) continue;
    connectedIds.add(id);
    const nexts = adjacency.get(id);
    if (nexts) for (let nextIndex = 0; nextIndex < nexts.length; nextIndex++) componentQueue.push(nexts[nextIndex]!);
  }
  const componentStarts: Module[] = [];
  for (let startIndex = 0; startIndex < layoutModules.length; startIndex++) {
    const item = layoutModules[startIndex]!;
    if (!item || typeof item !== "object") continue;
    if (connectedIds.has(item.id) && (item.catalogId === "start" || item.catalogId === "start-120")) componentStarts.push(item);
  }
  const anchor = componentStarts.length === 1
    ? componentStarts[0]!
    : componentStarts.find((item: Module) => distance2(item.inlet, module.inlet) < distance2(item.outlet, module.inlet));

  // A/B 标注只在同一类模块之间传播；起点不与 A/B 模块同类，早期借起点判断首个字母，
  // 多起点赛道无法保证那个起点就在当前 A/B 链上。这里直接从当前模块开始，按它在
  // 所有同类模块中的连通顺序交替 A/B，结果对单起点和多起点都一致。
  const sameKind = (item: Module) => item.catalogId === module.catalogId;
  const sameKindIds: string[] = [];
  const sameKindSet = new Set<string>();
  for (let index = 0; index < layoutModules.length; index++) {
    const item = layoutModules[index]!;
    if (!item || typeof item !== "object") continue;
    if (item.catalogId !== module.catalogId) continue;
    sameKindIds.push(item.id);
    sameKindSet.add(item.id);
  }
  const orderedQueue = anchor ? [anchor.id] : [module.id];
  const ordered = new Set<string>();
  for (let cursor = 0; cursor < orderedQueue.length; cursor++) {
    const id = orderedQueue[cursor]!;
    if (ordered.has(id)) continue;
    ordered.add(id);
    const nexts = adjacency.get(id);
    if (!nexts) continue;
    for (let nextIndex = 0; nextIndex < nexts.length; nextIndex++) {
      const next = nexts[nextIndex]!;
      if (sameKindSet.has(next)) orderedQueue.push(next);
    }
  }
  let currentLetter = startLetter;
  // 起点不参与 A/B 链，链上第一个同类模块从起点方向继承首个字母。
  for (let idIndex = 0; idIndex < sameKindIds.length; idIndex++) {
    const id = sameKindIds[idIndex]!;
    if (!ordered.has(id)) continue;
    letterMap.set(id, currentLetter);
    currentLetter = currentLetter === "A" ? "B" : "A";
  }
  const visited = new Set<string>();
  const queue = [module.id];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor]!;
    if (visited.has(id)) continue;
    visited.add(id);
    const current = moduleMap.get(id);
    if (!current || !sameKind(current)) continue;
    const nexts = adjacency.get(id);
    if (!nexts) continue;
    for (let nextIndex = 0; nextIndex < nexts.length; nextIndex++) {
      const next = nexts[nextIndex]!;
      if (visited.has(next) || !letterMap.has(id)) continue;
      const nextModule = moduleMap.get(next);
      if (!nextModule || !sameKind(nextModule)) continue;
      const letter = letterMap.get(id)!;
      letterMap.set(next, letter === "A" ? "B" : "A");
      queue.push(next);
    }
  }
  return letterMap.get(module.id) ?? defs[module.catalogId]?.label;
}

const bankedVisualCache = new WeakMap<any, any>();

/** 横坡弯道视觉修正：横坡弯道视觉修正 */
export function bankedCurveVisuals(layout: any) {
  const run = (target: any) => {
    const cached = bankedVisualCache.get(target);
    if (cached) return cached;
    let hasAngleBank = false;
    for (let bankIndex = 0; bankIndex < target.modules.length; bankIndex++) {
      if (isAngleBankCatalogId(target.modules[bankIndex]!.catalogId)) {
        hasAngleBank = true;
        break;
      }
    }
    if (!hasAngleBank) {
      const plain = { modules: target.modules, meshes: target.meshes };
      bankedVisualCache.set(target, plain);
      return plain;
    }

    const flat = buildFlatLayout(target);
    const moduleIds = new Map<string, Module>();
    for (let moduleIndex = 0; moduleIndex < flat.modules.length; moduleIndex++) {
      const module = flat.modules[moduleIndex]!;
      moduleIds.set(module.id, module);
    }
    const oldModuleIds = new Map<string, Module>();
    for (let moduleIndex = 0; moduleIndex < target.modules.length; moduleIndex++) {
      const module = target.modules[moduleIndex]!;
      oldModuleIds.set(module.id, module);
    }
    const moduleOrder = new Map<string, number>();
    for (let orderIndex = 0; orderIndex < target.modules.length; orderIndex++) moduleOrder.set(target.modules[orderIndex]!.id, orderIndex);
    const flatMeshes = new Map<string, Mesh[]>();
    for (let moduleIndex = 0; moduleIndex < flat.modules.length; moduleIndex++) flatMeshes.set(flat.modules[moduleIndex]!.id, []);
    for (let meshIndex = 0; meshIndex < flat.meshes.length; meshIndex++) {
      const mesh = flat.meshes[meshIndex]!;
      const list = flatMeshes.get(mesh.moduleId);
      if (list) list.push(mesh);
    }
    const transformedModules = new Map<string, Module>();
    const transformedMeshes = new Map<string, Mesh[]>();
    const adjacency = new Map<string, any[]>();
    for (let moduleIndex = 0; moduleIndex < target.modules.length; moduleIndex++) adjacency.set(target.modules[moduleIndex]!.id, []);
    for (let connectionIndex = 0; connectionIndex < target.connections.length; connectionIndex++) {
      const connection = target.connections[connectionIndex]!;
      if (!connection.connected) continue;
      const ownPort = connection.fromPort || "outlet";
      const otherPort = connection.toPort || "inlet";
      adjacency.get(connection.from)?.push({ id: connection.to, ownPort, otherPort });
      adjacency.get(connection.to)?.push({ id: connection.from, ownPort: otherPort, otherPort: ownPort });
    }

    const components = new Map<string, string[]>();
    const componentVisited = new Set<string>();
    for (let pieceIndex = 0; pieceIndex < target.modules.length; pieceIndex++) {
      const piece = target.modules[pieceIndex]!;
      if (!isAngleBankCatalogId(piece.catalogId)) continue;
      if (componentVisited.has(piece.id)) continue;
      const group = [piece.id];
      componentVisited.add(piece.id);
      for (let index = 0; index < group.length; index++) {
        const links = adjacency.get(group[index]!);
        if (!links) continue;
        for (let linkIndex = 0; linkIndex < links.length; linkIndex++) {
          const link = links[linkIndex]!;
          if (componentVisited.has(link.id)) continue;
          const neighbor = oldModuleIds.get(link.id)!;
          const current = oldModuleIds.get(group[index]!)!;
          if (
            neighbor.catalogId === current.catalogId &&
            isAngleCurveCatalogId(neighbor.catalogId) &&
            angleFamilyFromCatalogId(neighbor.catalogId) === angleFamilyFromCatalogId(current.catalogId)
          ) {
            componentVisited.add(link.id);
            group.push(link.id);
          }
        }
      }
      for (let idIndex = 0; idIndex < group.length; idIndex++) components.set(group[idIndex]!, group);
    }

    for (const componentEntry of components) {
      const id = componentEntry[0];
      const group = componentEntry[1];
      const leading = group[0] === id;
      if (!leading) continue;
      const groupSet = new Set(group);
      let anchorConnection: any;
      let anchorOrder = Infinity;
      for (let itemIndex = 0; itemIndex < target.connections.length; itemIndex++) {
        const item = target.connections[itemIndex]!;
        if (!item.connected || groupSet.has(item.from) === groupSet.has(item.to)) continue;
        if (!isAngleSlopeCatalogId(oldModuleIds.get(groupSet.has(item.from) ? item.to : item.from)!.catalogId)) continue;
        const order = moduleOrder.get(groupSet.has(item.from) ? item.from : item.to) ?? 0;
        if (order < anchorOrder) {
          anchorOrder = order;
          anchorConnection = item;
        }
      }
      const memberId = anchorConnection ? (groupSet.has(anchorConnection.from) ? anchorConnection.from : anchorConnection.to) : id;
      const portName = anchorConnection ? (groupSet.has(anchorConnection.from) ? anchorConnection.fromPort || "outlet" : anchorConnection.toPort || "inlet") : "inlet";
      const anchor = moduleIds.get(memberId)![portName];
      const heading = (anchor.heading + (portName === "outlet" ? 180 : 0)) * (Math.PI / 180);
      const bank = Number(angleFamilyFromCatalogId(oldModuleIds.get(id)!.catalogId)) * (Math.PI / 180);
      const forward = { x: Math.cos(heading), y: Math.sin(heading) };
      const side = { x: -forward.y, y: forward.x };
      const bankCos = Math.cos(bank);
      const bankSin = Math.sin(bank);
      const baseZ = oldModuleIds.get(memberId)![portName].z;
      const transform = (point: Point) => {
        const x = point.x - anchor.x;
        const y = point.y - anchor.y;
        const along = x * forward.x + y * forward.y;
        const across = x * side.x + y * side.y;
        return {
          ...point,
          x: anchor.x + along * bankCos * forward.x + across * side.x,
          y: anchor.y + along * bankCos * forward.y + across * side.y,
          z: baseZ + along * bankSin,
        };
      };
      for (let memberIndex = 0; memberIndex < group.length; memberIndex++) {
        const member = group[memberIndex]!;
        const original = moduleIds.get(member)!;
        const boundaries = new Array<Point[]>(original.boundaries.length);
        for (let boundaryIndex = 0; boundaryIndex < original.boundaries.length; boundaryIndex++) {
          const boundary = original.boundaries[boundaryIndex]!;
          const mapped = new Array<Point>(boundary.length);
          for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = transform(boundary[pointIndex]!);
          boundaries[boundaryIndex] = mapped;
        }
        transformedModules.set(member, {
          ...original,
          inlet: transform(original.inlet),
          outlet: transform(original.outlet),
          boundaries,
          visualBank: { heading, bank, baseZ },
        });
        const sourceMeshes = flatMeshes.get(member)!;
        const transformed = new Array<Mesh>(sourceMeshes.length);
        for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
          const mesh = sourceMeshes[meshIndex]!;
          const left = new Array<Point>(mesh.left.length);
          for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = transform(mesh.left[pointIndex]!);
          const right = new Array<Point>(mesh.right.length);
          for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = transform(mesh.right[pointIndex]!);
          const points = mesh.points || [];
          const mappedPoints = new Array<Point>(points.length);
          for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = transform(points[pointIndex]!);
          transformed[meshIndex] = { ...mesh, left, right, points: mappedPoints };
        }
        transformedMeshes.set(member, transformed);
      }
      for (let connectionIndex = 0; connectionIndex < target.connections.length; connectionIndex++) {
        const connection = target.connections[connectionIndex]!;
        if (!connection.connected || !groupSet.has(connection.from) || !groupSet.has(connection.to)) continue;
        const fromPort = connection.fromPort || "outlet";
        const toPort = connection.toPort || "inlet";
        const fromIndex = fromPort === "inlet" ? 0 : -1;
        const toIndex = toPort === "outlet" ? -1 : 0;
        const mirrored = fromPort === toPort !== (Boolean(oldModuleIds.get(connection.from)!.mirrored) !== Boolean(oldModuleIds.get(connection.to)!.mirrored));
        const fromMeshes = transformedMeshes.get(connection.from)!;
        const toMeshes = transformedMeshes.get(connection.to)!;
        for (let lane = 0; lane < fromMeshes.length; lane++) {
          for (let sideIndex = 0; sideIndex < MESH_SIDES.length; sideIndex++) {
            const sideName = MESH_SIDES[sideIndex]!;
            const oppositeSide = sideName === "left" ? "right" : "left";
            const sourcePoints = fromMeshes[lane]![sideName];
            const endpoint = sourcePoints[fromIndex === 0 ? 0 : sourcePoints.length - 1];
            const targetMesh = toMeshes[mirrored ? toMeshes.length - 1 - lane : lane]!;
            const targetSide = mirrored ? oppositeSide : sideName;
            const targetPoints = targetMesh[targetSide];
            const targetPoint = targetPoints[toIndex === 0 ? 0 : targetPoints.length - 1];
            targetPoint[toIndex === -1 ? targetPoint.length - 1 : 0] = endpoint;
          }
        }
      }
    }

    const moved = new Set<string>();
    const moduleAt = (id: string) => transformedModules.get(id) ?? moduleIds.get(id)!;
    const meshesAt = (id: string) => transformedMeshes.get(id) ?? flatMeshes.get(id)!;
    const connections: any[] = [];
    for (let connectionIndex = 0; connectionIndex < target.connections.length; connectionIndex++) {
      const connection = target.connections[connectionIndex]!;
      if (connection.connected) connections.push(connection);
    }
    connections.sort((a: any, b: any) => Math.min(moduleOrder.get(a.from) ?? 0, moduleOrder.get(a.to) ?? 0) - Math.min(moduleOrder.get(b.from) ?? 0, moduleOrder.get(b.to) ?? 0));

    for (let pass = 0; pass < target.modules.length; pass++) {
      let changed = false;
      for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
        const connection = connections[connectionIndex]!;
        let from = connection.from;
        let to = connection.to;
        let fromPort = connection.fromPort || "outlet";
        let toPort = connection.toPort || "inlet";
        const fromIsMoved = moved.has(from) && !moved.has(to);
        const fromIsUnmovedSlope = !isAngleBankCatalogId(oldModuleIds.get(from)!.catalogId) && !moved.has(from) && isAngleBankCatalogId(oldModuleIds.get(to)!.catalogId);
        if (fromIsMoved || fromIsUnmovedSlope) {
          const swapId = from;
          from = to;
          to = swapId;
          const swapPort = fromPort;
          fromPort = toPort;
          toPort = swapPort;
        }
        const fromModule = oldModuleIds.get(from)!;
        const toModule = oldModuleIds.get(to)!;
        if (isAngleBankCatalogId(fromModule.catalogId) && isAngleBankCatalogId(toModule.catalogId)) {
          if (components.get(from) === components.get(to)) continue;
        }
        if (isAngleBankCatalogId(toModule.catalogId)) {
          if (isAngleSlopeCatalogId(fromModule.catalogId)) {
            const current = moduleAt(from);
            transformedModules.set(from, {
              ...current,
              visualSeamBank: {
                ...(current.visualSeamBank || {}),
                [fromPort]: moduleAt(to).visualBank,
              },
            });
          }
          if (!moved.has(from)) continue;
        }
        if (!isAngleBankCatalogId(fromModule.catalogId) && !moved.has(from)) continue;
        if (moved.has(to)) continue;

        const fromMeshes = meshesAt(from);
        const toMeshes = meshesAt(to);
        const fromIndex = fromPort === "inlet" ? 0 : -1;
        const toIndex = toPort === "outlet" ? -1 : 0;
        const atFrom = (points: Point[]) => points[fromIndex === 0 ? 0 : points.length - 1]!;
        const atTo = (points: Point[]) => points[toIndex === 0 ? 0 : points.length - 1]!;
        const isCrossing = CROSSING_CATALOG_IDS.has(fromModule.catalogId) || CROSSING_CATALOG_IDS.has(toModule.catalogId);
        const mirrored = fromPort === toPort !== (Boolean(fromModule.mirrored) !== Boolean(toModule.mirrored));
        let pairings: Array<{ lane: number; side: "left" | "right" }>;
        if (isCrossing) {
          pairings = new Array(fromMeshes.length);
          for (let meshIndex = 0; meshIndex < fromMeshes.length; meshIndex++) {
            const mesh = fromMeshes[meshIndex]!;
            const fromLeft = atFrom(mesh.left);
            const fromRight = atFrom(mesh.right);
            let bestLane = 0;
            let bestSide: "left" | "right" = "left";
            let bestDistance = Infinity;
            for (let lane = 0; lane < toMeshes.length; lane++) {
              const other = toMeshes[lane]!;
              const leftDistance =
                distance(fromLeft, atTo(other.left)) + distance(fromRight, atTo(other.right));
              if (leftDistance < bestDistance) {
                bestDistance = leftDistance;
                bestLane = lane;
                bestSide = "left";
              }
              const rightDistance =
                distance(fromLeft, atTo(other.right)) + distance(fromRight, atTo(other.left));
              if (rightDistance < bestDistance) {
                bestDistance = rightDistance;
                bestLane = lane;
                bestSide = "right";
              }
            }
            pairings[meshIndex] = { lane: bestLane, side: bestSide };
          }
        } else {
          pairings = new Array(fromMeshes.length);
          for (let lane = 0; lane < fromMeshes.length; lane++) {
            pairings[lane] = {
              lane: mirrored ? toMeshes.length - 1 - lane : lane,
              side: mirrored ? "right" : "left",
            };
          }
        }

        const firstLeft = atFrom(fromMeshes[0]!.left);
        const firstRight = atFrom(fromMeshes[0]!.right);
        const before = { x: firstRight.x - firstLeft.x, y: firstRight.y - firstLeft.y, z: firstRight.z - firstLeft.z };
        const chosen = atTo(toMeshes[pairings[0]!.lane]![pairings[0]!.side]);
        const chosenOther = atTo(toMeshes[pairings[0]!.lane]![pairings[0]!.side === "left" ? "right" : "left"]);
        const after = { x: chosenOther.x - chosen.x, y: chosenOther.y - chosen.y, z: chosenOther.z - chosen.z };
        const beforeLength = Math.hypot(before.x, before.y, before.z);
        const afterLength = Math.hypot(after.x, after.y, after.z);
        if (Math.abs(beforeLength - afterLength) > 0.001) continue;
        const unit = (point: Point) => {
          const length = Math.hypot(point.x, point.y, point.z);
          return { x: point.x / length, y: point.y / length, z: point.z / length };
        };
        const a = unit(before);
        const b = unit(after);
        const normal = cross3(b, a);
        const normalLength = Math.hypot(normal.x, normal.y, normal.z);
        const cosine = b.x * a.x + b.y * a.y + b.z * a.z;
        if (cosine < -0.999) continue;
        const frame = normalLength
          ? { axis: { x: normal.x / normalLength, y: normal.y / normalLength, z: normal.z / normalLength }, sine: normalLength, cosine }
          : { axis: { x: 0, y: 0, z: 1 }, sine: 0, cosine: 1 };
        const rotate = (point: Point) => {
          const rotated = rotateAxis(
            { x: point.x - chosen.x, y: point.y - chosen.y, z: point.z - chosen.z },
            frame,
          );
          return { ...point, x: firstLeft.x + rotated.x, y: firstLeft.y + rotated.y, z: firstLeft.z + rotated.z };
        };
        const aligned = fromMeshes.every((mesh: Mesh, lane: number) =>
          MESH_SIDES.every((side) => {
            const source = atFrom(mesh[side]);
            const pairing = pairings[lane]!;
            const other = atTo(toMeshes[pairing.lane]![side === pairing.side ? "left" : "right"]);
            const target = rotate(other);
            return distance(source, target) < 0.001;
          }),
        );
        if (!aligned) continue;

        const movedIds = isAngleBankCatalogId(toModule.catalogId) ? components.get(to) || [to] : [to];
        for (let movedIndex = 0; movedIndex < movedIds.length; movedIndex++) moved.add(movedIds[movedIndex]!);
        if (isAngleBankCatalogId(toModule.catalogId) && isAngleSlopeCatalogId(fromModule.catalogId)) {
          const current = moduleAt(from);
          transformedModules.set(from, {
            ...current,
            visualSeamBank: { ...(current.visualSeamBank || {}), [toPort]: moduleAt(to).visualBank },
          });
        }
        for (let movedIndex = 0; movedIndex < movedIds.length; movedIndex++) {
          const id = movedIds[movedIndex]!;
          const current = moduleAt(id);
          const rotatedBoundaries = new Array<Point[]>(current.boundaries.length);
          for (let boundaryIndex = 0; boundaryIndex < current.boundaries.length; boundaryIndex++) {
            const boundary = current.boundaries[boundaryIndex]!;
            const mapped = new Array<Point>(boundary.length);
            for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = rotate(boundary[pointIndex]!);
            rotatedBoundaries[boundaryIndex] = mapped;
          }
          transformedModules.set(id, {
            ...current,
            visualFrame: frame,
            visualBank: current.visualBank ? { ...current.visualBank, frame } : undefined,
            inlet: rotate(current.inlet),
            outlet: rotate(current.outlet),
            boundaries: rotatedBoundaries,
          });
          const sourceMeshes = meshesAt(id);
          const rotatedMeshes = new Array<Mesh>(sourceMeshes.length);
          for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
            const mesh = sourceMeshes[meshIndex]!;
            const left = new Array<Point>(mesh.left.length);
            for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = rotate(mesh.left[pointIndex]!);
            const right = new Array<Point>(mesh.right.length);
            for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = rotate(mesh.right[pointIndex]!);
            const points = mesh.points || [];
            const mappedPoints = new Array<Point>(points.length);
            for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = rotate(points[pointIndex]!);
            rotatedMeshes[meshIndex] = { ...mesh, left, right, points: mappedPoints };
          }
          transformedMeshes.set(id, rotatedMeshes);
        }
        if (isAngleBankCatalogId(fromModule.catalogId) && isAngleSlopeCatalogId(toModule.catalogId)) {
          const current = moduleAt(from);
          transformedModules.set(from, {
            ...current,
            visualSeamBank: { ...(current.visualSeamBank || {}), [fromPort]: moduleAt(to).visualBank },
          });
        }
        changed = true;
      }
      if (!changed) break;
    }

    const resultModules = new Array<Module>(target.modules.length);
    for (let moduleIndex = 0; moduleIndex < target.modules.length; moduleIndex++) {
      resultModules[moduleIndex] = moduleAt(target.modules[moduleIndex]!.id);
    }
    const resultMeshes: Mesh[] = [];
    for (let moduleIndex = 0; moduleIndex < target.modules.length; moduleIndex++) {
      const module = target.modules[moduleIndex]!;
      const moduleMeshes = meshesAt(module.id);
      for (let meshIndex = 0; meshIndex < moduleMeshes.length; meshIndex++) resultMeshes.push(moduleMeshes[meshIndex]!);
    }
    const result = {
      modules: resultModules,
      meshes: resultMeshes,
    };
    const resultById = new Map<string, Module>();
    for (let moduleIndex = 0; moduleIndex < result.modules.length; moduleIndex++) {
      const module = result.modules[moduleIndex]!;
      resultById.set(module.id, module);
    }

    const connected: any[] = [];
    for (let connectionIndex = 0; connectionIndex < target.connections.length; connectionIndex++) {
      const connection = target.connections[connectionIndex]!;
      if (connection.connected) connected.push(connection);
    }
    for (let connectionIndex = 0; connectionIndex < connected.length; connectionIndex++) {
      const connection = connected[connectionIndex]!;
      const anchor = {
        module: resultById.get(connection.from)!,
        port: connection.fromPort || "outlet",
      };
      const targetRef = {
        module: resultById.get(connection.to)!,
        port: connection.toPort || "inlet",
      };
      if (!anchor.module || !targetRef.module) continue;
      if (distance(anchor.module[anchor.port], targetRef.module[targetRef.port]) < 1e-6) continue;
      const fromIsEarlier = (moduleOrder.get(anchor.module.id) ?? 0) >= (moduleOrder.get(targetRef.module.id) ?? 0);
      const first = fromIsEarlier ? anchor : targetRef;
      const second = fromIsEarlier ? targetRef : anchor;
      const chainInfo = chainFromPort(result, connected, first, undefined, connection);
      alignChain(result, first, second, chainInfo.chain, chainInfo.lengths, chainInfo.total);
    }

    bankedVisualCache.set(target, result);
    return result;
  };
  return run(layout);
}

/** 断崖模块视觉连接的端口：断崖模块视觉连接的端口 */
export function findVisuallyJoinedCliffPorts(modules: Module[], meshes: Mesh[]) {
  const groups = new Map<string, Mesh[]>();
  const sourceMeshes = meshes || [];
  for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
    const mesh = sourceMeshes[meshIndex]!;
    // 网格项可能来自损坏的导入赛道；缺模块归属或空点容器会让断崖视觉连接
    // 分组时抛错或把坏点当成有效端口，整块画布因此无法显示。
    if (!mesh || typeof mesh !== "object" || typeof mesh.moduleId !== "string") continue;
    if (!Array.isArray(mesh.left) || !Array.isArray(mesh.right) || !mesh.left.length || !mesh.right.length) continue;
    if (!groups.has(mesh.moduleId)) groups.set(mesh.moduleId, []);
    groups.get(mesh.moduleId)!.push(mesh);
  }
  const sortedGroups = new Map<string, Mesh[]>();
  const sortedGroup = (moduleId: string): Mesh[] => {
    let list = sortedGroups.get(moduleId);
    if (!list) {
      list = [...(groups.get(moduleId) || [])].sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex);
      sortedGroups.set(moduleId, list);
    }
    return list;
  };
  const edges = (moduleId: string, port: string) => {
    const list = sortedGroup(moduleId);
    if (!list.length) return null;
    const index = port === "inlet" ? 0 : -1;
    const first = list[0]!.left;
    const last = list[list.length - 1]!.right;
    const firstPoint = first[index === 0 ? 0 : first.length - 1];
    const lastPoint = last[index === 0 ? 0 : last.length - 1];
    if (!firstPoint || !lastPoint) return null;
    return [firstPoint, lastPoint];
  };
  const sameEdge = (a: Point[] | null, b: Point[] | null) => {
    if (!a || !b) return false;
    if (!a[0] || !a[1] || !b[0] || !b[1]
      || ![a[0], a[1], b[0], b[1]].every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) return false;
    return Math.min(Math.max(distance(a[0]!, b[0]!), distance(a[1]!, b[1]!)), Math.max(distance(a[0]!, b[1]!), distance(a[1]!, b[0]!))) < 0.001;
  };
  const result = new Set<string>();
  const allModules = modules || [];
  /** 预先求解每个模块两端的边界，避免 O(n²) 配对时反复走 map 查找与排序缓存。 */
  const edgesByModule = new Map<string, { inlet: ReturnType<typeof edges>; outlet: ReturnType<typeof edges> }>();
  const edgesList = new Array<{ inlet: ReturnType<typeof edges>; outlet: ReturnType<typeof edges> }>(allModules.length);
  for (let moduleIndex = 0; moduleIndex < allModules.length; moduleIndex++) {
    const piece = allModules[moduleIndex]!;
    const entry = { inlet: edges(piece.id, "inlet"), outlet: edges(piece.id, "outlet") };
    edgesList[moduleIndex] = entry;
    edgesByModule.set(piece.id, entry);
  }
  for (let moduleIndex = 0; moduleIndex < allModules.length; moduleIndex++) {
    const piece = allModules[moduleIndex]!;
    if (piece.databaseShape?.kind !== "cliff") continue;
    for (let portIndex = 0; portIndex < PORT_NAMES.length; portIndex++) {
      const port = PORT_NAMES[portIndex]!;
      const edge = edgesByModule.get(piece.id)![port];
      let joined = false;
      for (let index = 0; index < allModules.length; index++) {
        const other = allModules[index]!;
        if (other.id === piece.id) continue;
        const otherEdges = edgesList[index]!;
        if (sameEdge(edge, otherEdges.inlet) || sameEdge(edge, otherEdges.outlet)) {
          joined = true;
          break;
        }
      }
      if (joined) {
        result.add(`${piece.id}:${port}`);
      }
    }
  }
  return result;
}

/** 两个四边形是否相交：两个四边形是否真正相交 */
function polygonsOverlap(a: Point[], b: Point[]) {
  for (let side = 0; side < 2; side++) {
    const polygon = side === 0 ? a : b;
    for (let i = 0; i < polygon.length; i++) {
      const from = polygon[i]!;
      const to = polygon[(i + 1) % polygon.length]!;
      const dx = to.y - from.y;
      const dy = from.x - to.x;
      const length = Math.sqrt(dx * dx + dy * dy);
      if (length < 1e-9) continue;
      const invLength = 1 / length;
      let aMin = Infinity;
      let aMax = -Infinity;
      let bMin = Infinity;
      let bMax = -Infinity;
      for (let pointIndex = 0; pointIndex < a.length; pointIndex++) {
        const point = a[pointIndex]!;
        const projection = (point.x * dx + point.y * dy) * invLength;
        aMin = Math.min(aMin, projection);
        aMax = Math.max(aMax, projection);
      }
      for (let pointIndex = 0; pointIndex < b.length; pointIndex++) {
        const point = b[pointIndex]!;
        const projection = (point.x * dx + point.y * dy) * invLength;
        bMin = Math.min(bMin, projection);
        bMax = Math.max(bMax, projection);
      }
      if (aMax <= bMin + 1e-6 || bMax <= aMin + 1e-6) return false;
    }
  }
  return true;
}

/** 检测跨层交叉区：检测不属于同一连接的跨层交叉区 */
/** 交叉区候选桶边长（毫米级渲染单位）：过小会让长 segment 跨多桶增大插入成本，过大桶内配对爆炸。10 是实测平衡点。 */
const CROSSING_BUCKET_SIZE = 10;
export function findCrossingZones(meshes: Mesh[], connections: any[]) {
  // moduleId 映射为数字索引，避免配对循环里反复拼接字符串键
  const moduleIndex = new Map<string, number>();
  const indexOf = (id: string) => {
    let index = moduleIndex.get(id);
    if (index === undefined) {
      index = moduleIndex.size;
      moduleIndex.set(id, index);
    }
    return index;
  };
  const modulePairCode = (a: number, b: number) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const connected = new Set<number>();
  const sourceConnections = connections || [];
  for (let connectionIndex = 0; connectionIndex < sourceConnections.length; connectionIndex++) {
    const item = sourceConnections[connectionIndex]!;
    if (!item.connected) continue;
    connected.add(modulePairCode(indexOf(item.from), indexOf(item.to)));
  }
  const buckets = new Map<number, number[]>();
  const zones: any[] = [];
  const sourceMeshes = meshes || [];
  for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
    const mesh = sourceMeshes[meshIndex]!;
    // 网格可能来自损坏的导入数据；缺少完整点容器时跳过，避免读 .length/.x 抛错。
    if (!mesh || !Array.isArray(mesh.left) || !Array.isArray(mesh.right) || mesh.left.length < 2 || mesh.right.length < 2) continue;
    const moduleIdx = indexOf(mesh.moduleId);
    const segmentCount = Math.min(mesh.left.length, mesh.right.length);
    for (let index = 1; index < segmentCount; index++) {
      const p0 = mesh.left[index - 1]!;
      const p1 = mesh.left[index]!;
      const p2 = mesh.right[index]!;
      const p3 = mesh.right[index - 1]!;
      if (!p0 || !p1 || !p2 || !p3) continue;
      const points = [p0, p1, p2, p3];
      const minX = Math.min(p0.x, p1.x, p2.x, p3.x);
      const maxX = Math.max(p0.x, p1.x, p2.x, p3.x);
      const minY = Math.min(p0.y, p1.y, p2.y, p3.y);
      const maxY = Math.max(p0.y, p1.y, p2.y, p3.y);
      const z = (p0.z || 0) * 0.25 + (p1.z || 0) * 0.25 + (p2.z || 0) * 0.25 + (p3.z || 0) * 0.25;
      const id = zones.push({ moduleId: mesh.moduleId, moduleIdx, points, minX, maxX, minY, maxY, z }) - 1;
      const minBucketX = Math.floor(minX / CROSSING_BUCKET_SIZE);
      const maxBucketX = Math.floor(maxX / CROSSING_BUCKET_SIZE);
      const minBucketY = Math.floor(minY / CROSSING_BUCKET_SIZE);
      const maxBucketY = Math.floor(maxY / CROSSING_BUCKET_SIZE);
      for (let x = minBucketX; x <= maxBucketX; x++) {
        for (let y = minBucketY; y <= maxBucketY; y++) {
          // 网格索引远小于 1e6，数字键比 `${x},${y}` 字符串拼接更快且无碰撞
          const key = x * 1e6 + y;
          let bucket = buckets.get(key);
          if (!bucket) buckets.set(key, (bucket = []));
          bucket.push(id);
        }
      }
    }
  }

  const pairs = new Map<string, any[]>();
  // 一个 zone 对会落入多个网格桶；早期用 zone id 拼 key 查询 pairs（其键实为 moduleId 对），
  // 格式不同导致去重失效，同一对在不同桶里被反复做 polygonsOverlap。此处显式按 zone 对去重。
  const checkedPairs = new Set<number>();
  for (const bucket of buckets.values()) {
    checkedPairs.clear();
    for (let i = 0; i < bucket.length; i++) {
      const zi = bucket[i]!;
      const first = zones[zi]!;
      for (let j = i + 1; j < bucket.length; j++) {
        const zj = bucket[j]!;
        const second = zones[zj]!;
        if (first.moduleIdx === second.moduleIdx || connected.has(modulePairCode(first.moduleIdx, second.moduleIdx))) continue;
        if (Math.abs(first.z - second.z) < 2 || first.maxX <= second.minX || second.maxX <= first.minX || first.maxY <= second.minY || second.maxY <= first.minY) continue;
        const pairCode = zi * 1e6 + zj;
        if (checkedPairs.has(pairCode)) continue;
        checkedPairs.add(pairCode);
        if (!polygonsOverlap(first.points, second.points)) continue;
        const upper = first.z > second.z ? first : second;
        const lower = upper === first ? second : first;
        const pairKey = `${upper.moduleId}|${lower.moduleId}`;
        let list = pairs.get(pairKey);
        if (!list) pairs.set(pairKey, (list = []));
        list.push({
          minX: Math.min(first.minX, second.minX),
          maxX: Math.max(first.maxX, second.maxX),
          minY: Math.min(first.minY, second.minY),
          maxY: Math.max(first.maxY, second.maxY),
        });
      }
    }
  }

  const result: any[] = [];
  for (const [key, regions] of pairs) {
    const [upper, lower] = key.split("|");
    const merged: any[] = [];
    for (let regionIndex = 0; regionIndex < regions.length; regionIndex++) {
      const region = regions[regionIndex]!;
      let existing: any = null;
      for (let index = 0; index < merged.length; index++) {
        const item = merged[index]!;
        if (region.minX <= item.maxX + 6 && item.minX <= region.maxX + 6 && region.minY <= item.maxY + 6 && item.minY <= region.maxY + 6) {
          existing = item;
          break;
        }
      }
      if (!existing) {
        merged.push({ ...region });
        continue;
      }
      existing.minX = Math.min(existing.minX, region.minX);
      existing.maxX = Math.max(existing.maxX, region.maxX);
      existing.minY = Math.min(existing.minY, region.minY);
      existing.maxY = Math.max(existing.maxY, region.maxY);
    }
    for (let regionIndex = 0; regionIndex < merged.length; regionIndex++) {
      const region = merged[regionIndex]!;
      result.push({
        upper,
        lower,
        minX: region.minX - 6,
        maxX: region.maxX + 6,
        minY: region.minY - 6,
        maxY: region.maxY + 6,
      });
    }
  }
  return result;
}

/** 按连接摆放并处理断崖的最终视觉布局：按连接摆放、处理掉落断崖后的最终视觉布局 */
const visualLayoutCache = new WeakMap<object, ReturnType<typeof prepareVisualLayoutUncached>>();
export function prepareVisualLayout(layout: any) {
  if (layout && typeof layout === "object") {
    const cached = visualLayoutCache.get(layout);
    if (cached) return cached;
  }
  const result = prepareVisualLayoutUncached(layout);
  if (layout && typeof layout === "object") visualLayoutCache.set(layout, result);
  return result;
}

function prepareVisualLayoutUncached(layout: any) {
  const visitedModules = bankedCurveVisuals(layout);
  const moduleMap = new Map<string, Module>();
  const meshMap = new Map<string, Mesh[]>();
  const visitedModuleList = visitedModules.modules as Module[];
  for (let moduleIndex = 0; moduleIndex < visitedModuleList.length; moduleIndex++) {
    const module = visitedModuleList[moduleIndex]!;
    moduleMap.set(module.id, module);
    meshMap.set(module.id, []);
  }
  const visitedMeshList = visitedModules.meshes as Mesh[];
  for (let meshIndex = 0; meshIndex < visitedMeshList.length; meshIndex++) {
    const mesh = visitedMeshList[meshIndex]!;
    const bucket = meshMap.get(mesh.moduleId);
    if (bucket) bucket.push(mesh);
  }
  const adjacency = new Map<string, any[]>();
  for (let moduleIndex = 0; moduleIndex < visitedModuleList.length; moduleIndex++) adjacency.set(visitedModuleList[moduleIndex]!.id, []);
  const layoutConnections = layout.connections || [];
  for (let connectionIndex = 0; connectionIndex < layoutConnections.length; connectionIndex++) {
    const connection = layoutConnections[connectionIndex]!;
    if (!connection.connected) continue;
    const ownPort = connection.fromPort || "outlet";
    const otherPort = connection.toPort || "inlet";
    adjacency.get(connection.from)?.push({ id: connection.to, ownPort, otherPort });
    adjacency.get(connection.to)?.push({ id: connection.from, ownPort: otherPort, otherPort: ownPort });
  }

  const cliffCuts: Array<{ id: string; port: string }> = [];
  const dropped = new Set<string>();
  const dropConnections = layout.dropConnections || [];
  for (let connectionIndex = 0; connectionIndex < dropConnections.length; connectionIndex++) {
    const connection = dropConnections[connectionIndex]!;
    adjacency.get(connection.from)?.push({ id: connection.to, ownPort: connection.fromPort, otherPort: connection.toPort, drop: true });
    dropped.add(connection.to);
    const isCliff = moduleMap.get(connection.to)?.databaseShape?.kind === "cliff";
    cliffCuts.push({ id: isCliff ? connection.to : connection.from, port: isCliff ? connection.toPort : connection.fromPort });
  }
  for (const id of [...dropped]) {
    const links = adjacency.get(id);
    if (!links) continue;
    for (const link of links) dropped.add(link.id);
  }

  const ordered = dropped.size
    ? visitedModules.modules.slice().sort((a: Module, b: Module) => Number(dropped.has(a.id)) - Number(dropped.has(b.id)))
    : visitedModules.modules;
  const seen = new Set<string>();
  for (let rootIndex = 0; rootIndex < ordered.length; rootIndex++) {
    const root = ordered[rootIndex]!;
    if (seen.has(root.id)) continue;
    seen.add(root.id);
    const queue = [root.id];
    for (let index = 0; index < queue.length; index++) {
      const currentId = queue[index]!;
      const current = moduleMap.get(currentId)!;
      const links = adjacency.get(currentId);
      if (!links) continue;
      for (let linkIndex = 0; linkIndex < links.length; linkIndex++) {
        const link = links[linkIndex]!;
        if (seen.has(link.id)) continue;
        seen.add(link.id);
        queue.push(link.id);
        const neighbor = moduleMap.get(link.id)!;
        if (!link.drop && (current.visualBank || current.visualFrame) || neighbor.visualBank || neighbor.visualFrame) continue;

        const fromPort = current[link.ownPort]!;
        const toPort = neighbor[link.otherPort]!;
        let ownHeading = fromPort.heading;
        if (link.drop && (current.visualBank || current.visualFrame)) {
          const meshes = meshMap.get(currentId)!;
          const edgeIndex = link.ownPort === "inlet" ? 0 : -1;
          const firstPoints = meshes[0]!.left;
          const lastPoints = meshes[meshes.length - 1]!.right;
          const first = firstPoints[edgeIndex === 0 ? 0 : firstPoints.length - 1]!;
          const last = lastPoints[edgeIndex === 0 ? 0 : lastPoints.length - 1]!;
          ownHeading = (Math.atan2(first.x - last.x, last.y - first.y) * 180) / Math.PI;
          if (Math.cos(((ownHeading - fromPort.heading) * Math.PI) / 180) < 0) ownHeading += 180;
        }
        const delta = (ownHeading + (link.ownPort === link.otherPort ? 180 : 0) - toPort.heading + 540) % 360 - 180;
        const deltaRad = (delta * Math.PI) / 180;
        const cosine = Math.cos(deltaRad);
        const sine = Math.sin(deltaRad);
        const place = (point: Point) => {
          const x = point.x - toPort.x;
          const y = point.y - toPort.y;
          return {
            ...point,
            x: fromPort.x + x * cosine - y * sine,
            y: fromPort.y + x * sine + y * cosine,
            z: link.drop ? point.z : fromPort.z + (point.z - toPort.z),
          };
        };
        const withHeading = (point: Point) => ({ ...place(point), heading: point.heading + delta });
        if (Math.hypot(fromPort.x - toPort.x, fromPort.y - toPort.y, link.drop ? 0 : fromPort.z - toPort.z) < 1e-9 && Math.abs(delta) < 1e-9) continue;

        const placedCenterline = new Array<Point>(neighbor.centerline.length);
        for (let pointIndex = 0; pointIndex < neighbor.centerline.length; pointIndex++) {
          placedCenterline[pointIndex] = place(neighbor.centerline[pointIndex]!);
        }
        const placedBoundaries = new Array<Point[]>(neighbor.boundaries.length);
        for (let boundaryIndex = 0; boundaryIndex < neighbor.boundaries.length; boundaryIndex++) {
          const boundary = neighbor.boundaries[boundaryIndex]!;
          const mapped = new Array<Point>(boundary.length);
          for (let pointIndex = 0; pointIndex < boundary.length; pointIndex++) mapped[pointIndex] = place(boundary[pointIndex]!);
          placedBoundaries[boundaryIndex] = mapped;
        }
        moduleMap.set(link.id, {
          ...neighbor,
          pose: { ...place(neighbor.pose), angle: neighbor.pose.angle + delta },
          inlet: withHeading(neighbor.inlet),
          outlet: withHeading(neighbor.outlet),
          centerline: placedCenterline,
          boundaries: placedBoundaries,
        });
        const sourceMeshes = meshMap.get(link.id)!;
        const placedMeshes = new Array<Mesh>(sourceMeshes.length);
        for (let meshIndex = 0; meshIndex < sourceMeshes.length; meshIndex++) {
          const mesh = sourceMeshes[meshIndex]!;
          const left = new Array<Point>(mesh.left.length);
          for (let pointIndex = 0; pointIndex < mesh.left.length; pointIndex++) left[pointIndex] = place(mesh.left[pointIndex]!);
          const right = new Array<Point>(mesh.right.length);
          for (let pointIndex = 0; pointIndex < mesh.right.length; pointIndex++) right[pointIndex] = place(mesh.right[pointIndex]!);
          const points = mesh.points || [];
          const mappedPoints = new Array<Point>(points.length);
          for (let pointIndex = 0; pointIndex < points.length; pointIndex++) mappedPoints[pointIndex] = place(points[pointIndex]!);
          placedMeshes[meshIndex] = { ...mesh, left, right, points: mappedPoints };
        }
        meshMap.set(link.id, placedMeshes);
      }
    }
  }

  const modules = new Array<Module>(visitedModules.modules.length);
  for (let moduleIndex = 0; moduleIndex < visitedModules.modules.length; moduleIndex++) {
    const module = visitedModules.modules[moduleIndex]! as Module;
    modules[moduleIndex] = moduleMap.get(module.id) ?? module;
  }
  const meshes: Mesh[] = [];
  for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
    const module = modules[moduleIndex]!;
    const bucket = meshMap.get(module.id);
    if (bucket) {
      for (let meshIndex = 0; meshIndex < bucket.length; meshIndex++) meshes.push(bucket[meshIndex]!);
    } else {
      const fallbackMeshes = visitedModules.meshes as Mesh[];
      for (let meshIndex = 0; meshIndex < fallbackMeshes.length; meshIndex++) {
        const mesh = fallbackMeshes[meshIndex]!;
        if (mesh.moduleId === module.id) meshes.push(mesh);
      }
    }
  }
  const resolvedCliffCuts = new Array(cliffCuts.length);
  for (let cutIndex = 0; cutIndex < cliffCuts.length; cutIndex++) {
    const { id, port } = cliffCuts[cutIndex]!;
    resolvedCliffCuts[cutIndex] = moduleMap.get(id)?.[port];
  }
  return {
    cliffCuts: resolvedCliffCuts,
    modules,
    meshes,
  };
}
