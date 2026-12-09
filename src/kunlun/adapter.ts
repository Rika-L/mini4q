import type { TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { heightColor } from "@/render2d/height-color";
import {
  catalog5,
  solveTrackLayout,
  buildTrackVisualScene,
  withKunlunHeightColor,
  type KLConnection,
  type KLCatalogDef,
  type KLLayout,
  type KLModuleInput,
  type KLVisualScene,
} from "./index";

/** 1 cm = 10 mm，昆仑内部 1 mm = 0.12 单位 */
export const CM_TO_UNITS = 1.2;
export const MM_TO_UNITS = 0.12;

/** 对应关系在零件目录里，由 kunlun-map 统一维护 */
const matchOf = (piece: TrackLayout["pieces"][number]) => piece.def?.kunlunId
  ? { id: piece.def.kunlunId }
  : piece.def && kunlunMatch(piece.def.id);

const rotate = (x: number, y: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: x * Math.cos(rad) - y * Math.sin(rad), y: x * Math.sin(rad) + y * Math.cos(rad) };
};

/**
 * 把编辑器布局转成昆仑的模块位姿。
 *
 * 昆仑的零件尺寸与我们目录里的估算值不同，直接用我们的入口坐标会让端口接不上。
 * 因此顺序拼接的模块按昆仑自己的端口数据逐段接续（转角、镜像、反向端口仍取编辑器状态）；
 * 自由摆放的模块从编辑器保存的位置起算，后续模块再从它的昆仑出口继续。
 */
export function buildKunlunModules(layout: TrackLayout): KLModuleInput[] {
  const modules: KLModuleInput[] = [];
  /** 下一段赛道在昆仑坐标里的入口：位置、朝向、高度 */
  let cursor = { x: 0, y: 0, heading: 0, z: 0 };

  for (const piece of layout.pieces) {
    const mapped = matchOf(piece);
    const id = mapped?.id;
    if (!id || !catalog5[id]) continue;
    const def = catalog5[id]!;
    const mirrored = piece.flip;
    const reversed = !!piece.piece.reverse;
    const turn = piece.piece.turn || 0;

    const free = piece.piece.free;
    const entry = free
      ? { x: free.x * CM_TO_UNITS, y: free.y * CM_TO_UNITS, heading: free.heading + turn, z: piece.entry.z * MM_TO_UNITS }
      : { ...cursor, heading: cursor.heading + turn };

    let x = entry.x;
    let y = entry.y;
    let rotation = entry.heading;
    if (reversed) {
      const local = { x: def.outlet.x, y: mirrored ? -def.outlet.y : def.outlet.y };
      const outletHeading = mirrored ? -def.outlet.heading : def.outlet.heading;
      rotation = entry.heading + 180 - outletHeading;
      const offset = rotate(local.x, local.y, rotation);
      x -= offset.x;
      y -= offset.y;
    }

    const deltaZ = def.elevation.at(-1)!.z - def.elevation[0]!.z;
    const input: KLModuleInput = {
      id: piece.piece.uid,
      catalogId: id,
      x,
      y,
      rotation: ((rotation % 360) + 360) % 360,
      mirrored,
      // 昆仑的 z 是模块本地 inlet 的高度；反向模块的行进入口在本地 outlet，需减去高差
      z: reversed ? entry.z - deltaZ : entry.z,
      portsReversed: reversed,
    };
    if (modules.at(-1) && catalog5[modules.at(-1)!.catalogId]?.databaseShape.kind === "cliff") {
      input.detachedFromModuleId = modules.at(-1)!.id;
      input.z = 0;
    }
    modules.push(input);

    // 出口：反向模块从本地 inlet 离开，方向与本地 inlet 相反
    const localExit = reversed
      ? { x: def.inlet.x, y: mirrored ? -def.inlet.y : def.inlet.y }
      : { x: def.outlet.x, y: mirrored ? -def.outlet.y : def.outlet.y };
    const localHeading = mirrored ? -def.outlet.heading : def.outlet.heading;
    const exitHeading = reversed
      ? rotation + (mirrored ? -def.inlet.heading : def.inlet.heading) + 180
      : rotation + localHeading;
    const offset = rotate(localExit.x, localExit.y, rotation);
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
 * 昆仑规定角度坡道只能接同角度的直道/弯道，我们的目录里没有这种端口约束。
 * 因此在适配层把端口统一为 universal：几何、高度、场景仍完全由昆仑代码生成。
 */
export const KUNLUN_CATALOG: Record<string, KLCatalogDef> = Object.fromEntries(
  Object.entries(catalog5).map(([id, def]) => [
    id,
    {
      ...def,
      inlet: { ...def.inlet, connector: "universal", acceptsConnectors: undefined },
      outlet: { ...def.outlet, connector: "universal", acceptsConnectors: undefined },
    },
  ]),
);

/** 昆仑求解：模块足迹、连接关系、车道网格都由昆仑几何代码生成 */
export function buildKunlunLayout(layout: TrackLayout, catalog: Record<string, KLCatalogDef> = KUNLUN_CATALOG): KLLayout {
  return solveTrackLayout(buildKunlunModules(layout), catalog);
}

/** 昆仑 3D 场景构建：地台、面、线、标注都由昆仑代码生成 */
export function buildKunlunVisual(layout: TrackLayout, colorMode: "family" | "height" = "height"): KLVisualScene {
  const solved = buildKunlunLayout(layout);
  // 编辑器允许高度不闭合的闭环（底部会提示高度差）。昆仑会因此拒绝接缝，
  // 但只要端口位置重合，画面上仍应按接上处理，否则闭环会出现一道假断口。
  for (const connection of solved.connections as KLConnection[]) {
    if (connection.connected || connection.reason !== "height-mismatch") continue;
    const from = solved.modules.find((m) => m.id === connection.from);
    const to = solved.modules.find((m) => m.id === connection.to);
    const port = connection.fromPort === "outlet" ? from?.outlet : from?.inlet;
    const other = connection.toPort === "outlet" ? to?.outlet : to?.inlet;
    if (port && other && Math.hypot(port.x - other.x, port.y - other.y) < 0.01) connection.connected = true;
  }
  // 家族色模式保持昆仑原版取色；高度色模式才注入项目全局海拔取色。
  // 颜色在 buildTrackVisualScene 阶段就写进 faces[].color，必须在构建时决定。
  return colorMode === "family"
    ? buildTrackVisualScene(solved, KUNLUN_CATALOG)
    : withKunlunHeightColor(heightColor, () => buildTrackVisualScene(solved, KUNLUN_CATALOG));
}
