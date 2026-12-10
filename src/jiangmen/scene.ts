/* eslint-disable */
// @ts-nocheck
/**
 * TypeScript 忠实移植：昆仑 track-scene.js 的 buildTrackVisualScene。
 * 按原版顺序生成路面、墙面、底座、护栏、接缝、端盖、路印与标注；
 * 高度色通过显式 projectHeightColor 参数注入，不再修改生成文件。
 */
import type { KLLayout, KLVisualScene } from "./types";
import { catalog } from "./catalog";
import { mix, surfaceColor, type SurfaceShape } from "./colors";
import { ROAD_PRINT_LABELS, roadPrintFaces } from "./road-print";
import {
  angleFamilyFromCatalogId,
  angleSlopeCatalogId,
  isAngleBankCatalogId,
  isAngleCurveCatalogId,
  isAngleSlopeCatalogId,
} from "./runtime";
import { clipRoadToArrow, startArrow } from "./start-arrow";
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

export interface SceneOptions {
  /** 与昆仑 projectHeightColor 补丁一致的世界高度注入 */
  projectHeightColor?: (worldZMm: number, shape: SurfaceShape, localZMm: number, t: number) => string;
}

/** 昆仑 x()：连续同类弯道只保留一节标注 */
export function difficultyLabelModules(layout: any, defs: Record<string, any> = catalog) {
  const candidates = (layout.modules || []).filter((module: Module) => defs[module.catalogId]?.category === "难点" && defs[module.catalogId]?.label);
  const byId = new Map(candidates.map((module: Module) => [module.id, module]));
  const adjacency = new Map(candidates.map((module: Module) => [module.id, [] as string[]]));
  for (const connection of (layout.connections || []).filter((item: any) => item.connected)) {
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

/** 把昆仑求解结果转成可绘制的场景数据 */
export function buildTrackVisualSceneTS(layout: KLLayout, _catalog = catalog, options: SceneOptions = {}): KLVisualScene {
  const moduleDefs = _catalog;
  const visual = prepareVisualLayout(layout, moduleDefs);
  const moduleById = new Map<string, Module>(visual.modules.map((module: Module) => [module.id, module]));

  const unmodeled = new Set(layout.unmodeledElevation || []);
  const unmodeledIndex = layout.modules.findIndex((module) => unmodeled.has(module.id));
  const drawn = new Set(
    layout.modules.slice(0, unmodeledIndex < 0 ? undefined : unmodeledIndex).map((module) => module.id),
  );
  const solidMeshes = visual.meshes.filter((mesh: Mesh) => drawn.has(mesh.moduleId));
  const extentsPoints = solidMeshes.flatMap((mesh: Mesh) => [mesh.left, mesh.right]).flat();
  const geometryPoints = extentsPoints.length ? extentsPoints : [{ x: -40, y: -40, z: 0 }, { x: 40, y: 40, z: 0 }];
  const extents = geometryPoints.reduce(
    (acc: any, point: Point) => ({
      minX: Math.min(acc.minX, point.x),
      maxX: Math.max(acc.maxX, point.x),
      minY: Math.min(acc.minY, point.y),
      maxY: Math.max(acc.maxY, point.y),
      minZ: Math.min(acc.minZ, point.z),
      maxZ: Math.max(acc.maxZ, point.z),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: 0, maxZ: 0 },
  );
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
    (layout.connections || [])
      .filter((connection: any) => connection.connected)
      .flatMap((connection: any) => [
        `${connection.from}:${connection.fromPort || "outlet"}`,
        `${connection.to}:${connection.toPort || "inlet"}`,
      ]),
  );
  const visuallyJoinedCliffPorts = findVisuallyJoinedCliffPorts(visual.modules, solidMeshes);
  const startArrowCache = new Map<string, any>();

  for (const mesh of solidMeshes) {
    const module = moduleById.get(mesh.moduleId)!;
    const def = moduleDefs[module.catalogId] as any;
    if (!def?.databaseShape) continue;

    const shape = def.databaseShape as SurfaceShape & any;
    const laneShape = shape.lanes[mesh.laneIndex];
    if (!laneShape) continue;
    // 原昆仑条件按 3 车道版本写死；当前目录是 5 车道（4 条翻拱 + 1 条贴地），
    // 真正的中心拱面为中间车道（lane 2），其余拱面保持高度色、贴地车道留空。
    const isRainbowCenter =
      shape.key === "rainbow-changer" && mesh.laneIndex === Math.floor(shape.lanes.length / 2);
    if (shape.key === "start" && !startArrowCache.has(module.id)) startArrowCache.set(module.id, startArrow(module));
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
      if (isAngleSlopeCatalogId(module.catalogId)) {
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

    for (let segment = 1; segment < indices.length; segment++) {
      const from = indices[segment - 1]!;
      const to = indices[segment]!;
      const inletEdge = from === 0 && !connectedPorts.has(`${module.id}:inlet`);
      const outletEdge = to === lastIndex && !connectedPorts.has(`${module.id}:outlet`);
      const strokeEdges = [true, outletEdge, true, inletEdge];
      const undersideEdges = [inletEdge, true, outletEdge, true];
      const quad = [mesh.left[from]!, mesh.left[to]!, mesh.right[to]!, mesh.right[from]!];
      const dbLocalZ =
        (laneShape.left[from]!.z + laneShape.left[to]!.z + laneShape.right[to]!.z + laneShape.right[from]!.z) / 4 / MM_TO_UNITS +
        (shape.originZ || 0);
      // 横坡件的 3D 几何已由 visualBank 展平再整体倾斜，颜色应取这段道路的真实视觉高度，
      // 而不是数据库按车道横向倾斜的建模高度；这样与 2D 标准足迹的高度场一致。
      const worldBaseZ = Math.max(0, module.inlet.z / MM_TO_UNITS - (shape.originZ || 0));
      const visualBankZ =
        options.projectHeightColor && module.visualBank && isAngleBankCatalogId(module.catalogId)
          ? (quad[0]!.z + quad[1]!.z + quad[2]!.z + quad[3]!.z) / 4 / MM_TO_UNITS
          : null;
      const colorLocalZ = visualBankZ === null ? dbLocalZ : visualBankZ - worldBaseZ;
      const colorT = (to - 0.5) / lastIndex;
      const roadColor =
        isRainbowCenter
          ? "#FFBF00"
          : options.projectHeightColor
            ? options.projectHeightColor(colorLocalZ + worldBaseZ, shape, colorLocalZ, colorT)
            : surfaceColor(shape, dbLocalZ, colorT);

      faces.push({
        type: "road",
        moduleId: module.id,
        laneIndex: mesh.laneIndex,
        points: quad,
        color: shape.key === "start" ? "#F7F6F2" : roadColor,
        paintLayer,
        strokeEdges,
      });

      if (shape.key === "start") {
        for (const piece of startArrowCache.get(module.id)!.pieces) {
          const clipped = clipRoadToArrow(quad, piece);
          if (clipped.length) {
            faces.push({
              type: "road-paint",
              moduleId: module.id,
              laneIndex: mesh.laneIndex,
              points: clipped,
              color: roadColor,
              paintLayer: 1,
              strokeEdges: clipped.map(() => false),
            });
          }
        }
      }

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
          paintLayer,
          points: [side[from]!, side[to]!, wallTop(side[to]!, laneSide[to]!, to), wallTop(side[from]!, laneSide[from]!, from)],
          color,
          strokeEdges,
        });

        if ((mesh.laneIndex === 0 && isLeft) || (mesh.laneIndex === layout.lanes.length - 1 && !isLeft)) {
          const loopLike = ["crossover", "rainbow", "loop"].includes(shape.kind);
          const baseLower = (point: Point): Point => {
            if (shape.closedMesh) return lower(point);
            if (isAngleSlopeCatalogId(module.catalogId)) return { ...point, z: slopeBaseZ };
            if (!loopLike && (shape.peak || 0) > 0) {
              return { ...point, z: module.inlet.z - MM_TO_UNITS * (shape.originZ || 0) - 0.6 };
            }
            return { ...point, z: point.z - 0.6 };
          };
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

  const wallEnds = (moduleId: string, port: string) => {
    const groups = new Map<string, Face[]>();
    for (const face of faces) {
      if (face.type !== "wall" || face.moduleId !== moduleId) continue;
      const key = `${face.laneIndex}:${face.wallSide}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(face);
    }
    const bottomIndex = port === "inlet" ? 0 : 1;
    const topIndex = port === "inlet" ? 3 : 2;
    return [...groups.values()].map((group) => {
      const face = port === "inlet" ? group[0]! : group.at(-1)!;
      return { face, bottom: face.points[bottomIndex]!, top: face.points[topIndex]!, topIndex };
    });
  };

  for (const connection of (layout.connections || []).filter((item: any) => item.connected)) {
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
        for (const line of lines) {
          if (line.type !== "rail" || line.moduleId !== item.face.moduleId) continue;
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
  // 昆仑在生成任何盖片前先固定分组，后续新增的 seam-cover 不参与配对。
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

  for (const connection of (layout.connections || []).filter((item: any) => item.connected)) {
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
      for (const fromFace of fromList) {
        if (!toList.length) break;
        const center = edgeCenter(fromFace, fromPort);
        let nearest = 0;
        let nearestDistance = distance(center, edgeCenter(toList[0]!, toPort));
        for (let index = 1; index < toList.length; index++) {
          const value = distance(center, edgeCenter(toList[index]!, toPort));
          if (value < nearestDistance) {
            nearestDistance = value;
            nearest = index;
          }
        }
        if (isJump && nearestDistance > 1) continue;
        const toFace = toList.splice(nearest, 1)[0]!;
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
    if (!shape || (!shape.closedMesh && shape.kind !== "cliff" && !def.label?.includes("马鞍"))) continue;
    const unitsPerMm = Number(def.physical?.unitsPerMm) || 1;
    const shell = (Number(shape.shellThickness) || 5) * unitsPerMm;
    const fallbackZ = (module.visualBank ? module.visualBank.baseZ : module.inlet.z - (shape.originZ || 0) * unitsPerMm) - shell;
    const lowerCap = (point: Point): Point => (shape.intentionalClearance || module.visualBank ? { ...point, z: point.z - shell } : { ...point, z: fallbackZ });
    const perLane = shape.kind === "cliff" || shape.kind === "single-side-jump" ? solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id).sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex) : null;
    for (const port of ["inlet", "outlet"]) {
      if (connectedPorts.has(`${module.id}:${port}`) || visuallyJoinedCliffPorts.has(`${module.id}:${port}`)) continue;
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
    const meshes = solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id);
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      labels.push({
        moduleId: module.id,
        text: (def.label as string).replace(/^JCJC\s*/, ""),
        point: point[Math.floor(point.length / 2)],
      });
    }
  }

  for (const module of visual.modules) {
    if (!drawn.has(module.id) || !ROAD_PRINT_LABELS[module.catalogId]) continue;
    const meshes = solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id).sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex);
    roadPrints.push(...roadPrintFaces(module.catalogId, meshes, "3d").map((face) => ({ ...face, moduleId: module.id })));
  }

  const labelIds = new Set(difficultyLabelModules(layout, moduleDefs).map((module: Module) => module.id));
  for (const module of visual.modules) {
    if (!drawn.has(module.id) || !labelIds.has(module.id)) continue;
    const meshes = solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id);
    const point = meshes[Math.floor(meshes.length / 2)]?.points;
    if (point?.length) {
      difficultyLabels.push({
        moduleId: module.id,
        text: difficultyLabelText(layout, module, moduleDefs),
        point: point[Math.floor(point.length / 2)],
      });
    }
  }

  for (const connection of (layout.connections || []).filter((item: any) => item.connected)) {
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
        const meshes = solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id).sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex);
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

  // 昆仑 jump-* 断崖件的 elevation 全为 0，真实落差记录在 cliffDeckZ，
  // 切线本身没有高度差，现有 cliffCuts 循环不会生成落差面。这里按甲板高度
  // 补画从切线到地面的红色落差面，让 cliff-15/cliff-30 在视觉上区别于 cliff-ground。
  for (const module of visual.modules) {
    if (!drawn.has(module.id)) continue;
    const def = moduleDefs[module.catalogId] as any;
    const deckZ = Number(def?.cliffDeckZ) || 0;
    if (deckZ <= 0) continue;
    for (const port of ["inlet", "outlet"]) {
      const key = `${module.id}:${port}`;
      if (dropHandled.has(key)) continue;
      const point = module[port];
      if (!point || !cliffCuts.some((cut: Point) => cut && distance(cut, point) < 0.01)) continue;
      dropHandled.add(key);
      const meshes = solidMeshes.filter((mesh: Mesh) => mesh.moduleId === module.id).sort((a: Mesh, b: Mesh) => a.laneIndex - b.laneIndex);
      if (!meshes.length) continue;
      const index = port === "inlet" ? 0 : -1;
      const upperLeft = meshes[0]!.left.at(index)!;
      const upperRight = meshes.at(-1)!.right.at(index)!;
      const topZ = point.z + deckZ;
      const bottomZ = point.z;
      if (topZ - bottomZ < 1) continue;
      const top = [
        { ...clone(upperLeft), z: topZ },
        { ...clone(upperRight), z: topZ },
      ];
      faces.push({
        type: "drop-face",
        moduleId: module.id,
        portName: port,
        points: [...top, { ...clone(upperRight), z: bottomZ }, { ...clone(upperLeft), z: bottomZ }],
        color: "rgba(201,71,76,0.55)",
        paintLayer: 0,
        strokeEdges: [true, true, true, true],
      });
      lines.push({ type: "rail", moduleId: module.id, color: "#F08A8E", points: top, depthBias: 0.5 });
    }
  }

  const rainbowTilt = layout.modules.find((module) => moduleDefs[module.catalogId]?.databaseShape?.rainbowRoundedTiltDeg);
  const curveModule = layout.modules.find((module) => isAngleCurveCatalogId(module.catalogId));
  const bankStraight = layout.modules.find((module) => /^bank-straight-(20|30|45|60)$/.test(module.catalogId));
  const family = angleFamilyFromCatalogId(curveModule?.catalogId ?? "");
  const matchingBank = bankStraight?.catalogId === `bank-straight-${family}`
    ? bankStraight
    : layout.modules.find((module) => [3, 5].includes(Number(family)) && module.catalogId === angleSlopeCatalogId(family, 5));
  const pairing = layout.modules.length === 2 && curveModule && matchingBank
    ? layout.connections.find(
        (connection) => connection.connected && [connection.from, connection.to].includes(curveModule.id) && [connection.from, connection.to].includes(matchingBank.id),
      )
    : null;
  const curvePort = pairing ? (pairing.from === curveModule!.id ? pairing.fromPort || "outlet" : pairing.toPort || "inlet") : null;
  const entry = curvePort ? curveModule![curvePort] : null;
  const exit = curvePort ? curveModule![curvePort === "inlet" ? "outlet" : "inlet"] : null;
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
