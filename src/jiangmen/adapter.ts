import type { TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { heightColor } from "@/render2d/height-color";
import { catalog, getDefinition } from "./catalog";
import { surfaceColor, type SurfaceShape } from "./colors";
import { solveTrackLayoutTS } from "./geometry";
import { buildTrackVisualSceneTS } from "./scene";
import type { KLCatalogDef, KLConnection, KLLayout, KLModuleInput, KLVisualScene } from "./types";

/** 1 cm = 10 mm，赛道数据库内部 1 mm = 0.12 单位 */
export const CM_TO_UNITS = 1.2;
export const MM_TO_UNITS = 0.12;

/** 关系在零件目录里维护：把我们的零件 id 映射到数据库模块 id */
const matchOf = (piece: TrackLayout["pieces"][number]) => piece.def?.kunlunId
  ? { id: piece.def.kunlunId }
  : piece.def && kunlunMatch(piece.def.id);

/**
 * 编辑器布局可能来自未净化的草稿/导入数据。渲染内核的几何求解只接受有限数值，
 * 非有限转角/坐标/高度会让位姿、包围盒与车道网格全部退化成 NaN/Infinity，
 * 因此在这里统一按 0 降级，不把损坏输入传给下游。
 */
const finiteOrZero = (value: unknown): number => Number.isFinite(value) ? (value as number) : 0;

/**
 * 把编辑器布局转成渲染内核的模块位姿。
 *
 * 数据库零件的端口尺寸与我们目录里的估算值不同，直接用编辑器入口坐标会让端口接不上。
 * 因此顺序拼接的模块按模块自身端口数据逐段接续；自由摆放的模块从保存的位置起算，
 * 后续模块再从它的出口继续。转角、镜像与反向端口仍取编辑器状态。
 */
export function buildTrackModules(layout: TrackLayout): KLModuleInput[] {
  const modules: KLModuleInput[] = [];
  const offset = { x: 0, y: 0 };
  let cursor = { x: 0, y: 0, heading: 0, z: 0 };

  for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
    const piece = layout.pieces[pieceIndex]!;
    const mapped = matchOf(piece);
    const id = mapped?.id;
    const def = getDefinition(id ?? "");
    if (!def || !id) continue;
    const mirrored = piece.flip;
    const reversed = !!piece.piece.reverse;
    const turn = finiteOrZero(piece.piece.turn);

    const free = piece.piece.free;
    const entry = free
      ? {
          x: finiteOrZero(free.x) * CM_TO_UNITS,
          y: finiteOrZero(free.y) * CM_TO_UNITS,
          heading: finiteOrZero(free.heading) + turn,
          z: finiteOrZero(piece.entry.z) * MM_TO_UNITS,
        }
      : { ...cursor, heading: cursor.heading + turn };

    let x = entry.x;
    let y = entry.y;
    let rotation = entry.heading;
    let rotationCos = Math.cos((rotation * Math.PI) / 180);
    let rotationSin = Math.sin((rotation * Math.PI) / 180);
    if (reversed) {
      const local = { x: def.outlet.x, y: mirrored ? -def.outlet.y : def.outlet.y };
      const outletHeading = mirrored ? -def.outlet.heading : def.outlet.heading;
      rotation = entry.heading + 180 - outletHeading;
      const rad = (rotation * Math.PI) / 180;
      rotationCos = Math.cos(rad);
      rotationSin = Math.sin(rad);
      offset.x = local.x * rotationCos - local.y * rotationSin;
      offset.y = local.x * rotationSin + local.y * rotationCos;
      x -= offset.x;
      y -= offset.y;
    }

    const deltaZ = def.elevation[def.elevation.length - 1]!.z - def.elevation[0]!.z;
    const input: KLModuleInput = {
      id: piece.piece.uid,
      catalogId: id,
      x,
      y,
      rotation: ((rotation % 360) + 360) % 360,
      mirrored,
      z: reversed ? entry.z - deltaZ : entry.z,
      portsReversed: reversed,
    };
    const previous = modules[modules.length - 1];
    if (previous && getDefinition(previous.catalogId)?.databaseShape.kind === "cliff") {
      input.detachedFromModuleId = previous.id;
      input.z = 0;
    }
    modules.push(input);

    const localExit = reversed
      ? { x: def.inlet.x, y: mirrored ? -def.inlet.y : def.inlet.y }
      : { x: def.outlet.x, y: mirrored ? -def.outlet.y : def.outlet.y };
    const localHeading = mirrored ? -def.outlet.heading : def.outlet.heading;
    const exitHeading = reversed
      ? rotation + (mirrored ? -def.inlet.heading : def.inlet.heading) + 180
      : rotation + localHeading;
    offset.x = localExit.x * rotationCos - localExit.y * rotationSin;
    offset.y = localExit.x * rotationSin + localExit.y * rotationCos;
    cursor = {
      x: x + offset.x,
      y: y + offset.y,
      heading: exitHeading,
      z: def.databaseShape.kind === "cliff" ? 0 : entry.z + deltaZ * (reversed ? -1 : 1),
    };
  }
  return modules;
}

/**
 * 渲染内核不强制角度端口约束，编辑器也不维护这类约束。
 * 这里把端口统一为 universal，使任意顺序拼接都能参与几何求解。
 */
export const TRACK_CATALOG: Record<string, KLCatalogDef> = Object.fromEntries(
  Object.entries(catalog).map(([id, def]) => [
    id,
    {
      ...def,
      inlet: { ...def.inlet, connector: "universal", acceptsConnectors: undefined },
      outlet: { ...def.outlet, connector: "universal", acceptsConnectors: undefined },
    },
  ]),
);

/** 求解模块足迹、连接关系与车道网格 */
export function buildTrackLayout(layout: TrackLayout, defs: Record<string, KLCatalogDef> = TRACK_CATALOG): KLLayout {
  return solveTrackLayoutTS({
    laneCount: 5,
    layoutMode: "spatial",
    modules: buildTrackModules(layout),
    customDefinitions: defs,
  });
}

/** 构建可绘制场景：地台、面、线、标注与路印 */
/**
 * 场景构建缓存：96 模块赛道构建一次约 460ms，切换视图或重复渲染时不应重算。
 * layout 是不可变对象，内容变化会产生新对象，WeakMap 键自然失效；
 * 场景对象不被下游修改（LOD 只读取并生成新对象）。
 */
const visualSceneCache = new WeakMap<TrackLayout, Map<string, KLVisualScene>>();

export function buildVisualScene(layout: TrackLayout, colorMode: "family" | "height" = "height"): KLVisualScene {
  let byMode = visualSceneCache.get(layout);
  if (byMode) {
    const cached = byMode.get(colorMode);
    if (cached) return cached;
  } else {
    byMode = new Map();
    visualSceneCache.set(layout, byMode);
  }

  const solved = buildTrackLayout(layout);
  // 用 Map 索引模块，避免每条连接都线性查找（96 模块 × 95 连接原本要做近 2 万次比较）
  const moduleById = new Map<string, (typeof solved.modules)[number]>();
  for (let moduleIndex = 0; moduleIndex < solved.modules.length; moduleIndex++) {
    const module = solved.modules[moduleIndex]!;
    moduleById.set(module.id, module);
  }
  // 编辑器允许高度不闭合的闭环；端口重合时按接上处理，避免闭环出现假断口。
  const solvedConnections = solved.connections as KLConnection[];
  for (let connectionIndex = 0; connectionIndex < solvedConnections.length; connectionIndex++) {
    const connection = solvedConnections[connectionIndex]!;
    if (connection.connected || connection.reason !== "height-mismatch") continue;
    const from = moduleById.get(connection.from);
    const to = moduleById.get(connection.to);
    const port = connection.fromPort === "outlet" ? from?.outlet : from?.inlet;
    const other = connection.toPort === "outlet" ? to?.outlet : to?.inlet;
    if (port && other && Math.hypot(port.x - other.x, port.y - other.y) < 0.01) connection.connected = true;
  }

  const projectHeightColor = colorMode === "family"
    ? undefined
    : (z: number, shape: SurfaceShape, localZ: number, t: number) => {
        if (shape.key === "start" || shape.kind === "cliff") return surfaceColor(shape, localZ, t);
        return heightColor(z);
      };

  const scene = buildTrackVisualSceneTS(solved, TRACK_CATALOG, { projectHeightColor }) as KLVisualScene;
  byMode.set(colorMode, scene);
  return scene;
}
