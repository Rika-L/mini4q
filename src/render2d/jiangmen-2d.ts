import { normalizeAngle, TRACK_WIDTH, type TrackLayout } from "@/core/geom";
import { normalizeGridStep } from "@/core/model/grid";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { drawTrack2D, type KLCatalogDef, type KLLayout } from "@/jiangmen";
import type { KLPoint, KLTransform } from "@/jiangmen/types";
import { buildTrackLayout, TRACK_CATALOG, CM_TO_UNITS, MM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import { prepareVisualLayout } from "@/jiangmen/visual-layout";
import { surfaceColors } from "@/jiangmen/surface-colors";
import type { Camera, ScreenSize } from "./camera";
import { heightColor } from "./height-color";

/**
 * 把编辑器 2D 画布直接交给江门四驱联盟的 drawTrack2D。
 *
 * 江门四驱联盟原版按自己的单位（1 cm = 1.2 单位）和 y 轴向下坐标绘制；这里提供一个
 * transform，把江门四驱联盟坐标映射回我们的相机（y 轴向上）。模块足迹、高度配色、
 * 车道线、接缝盖片、起跑线和选中高亮都由江门四驱联盟代码生成，不再用我们的通用方块画法。
 */

interface JiangmenDrawInput {
  selectedUid?: string | null;
  /** 多选时的其它选中模块：江门画法用虚线高亮，与主选中的实线区分 */
  selectedUids?: readonly string[];
  showGrid?: boolean;
  gridStep?: number;
  colorMode?: "family" | "height";
  /** 使用标准平面足迹（图鉴、缩略图与编辑器 2D 画布均已启用） */
  planFootprint?: boolean;
}

const layoutCache = new WeakMap<TrackLayout, KLLayout>();
const planLayoutCache = new WeakMap<TrackLayout, KLLayout>();
const familyCatalogCache = new WeakMap<TrackLayout, Record<string, KLCatalogDef>>();
/** 接缝的静态几何：端口位置与切线方向只依赖布局，相机变化只影响屏幕中心。 */
type JoinedSeam = { x: number; y: number; ax: number; ay: number; bx: number; by: number };
const joinedSeamsCache = new WeakMap<TrackLayout, JoinedSeam[]>();
const seamLuminance = (data: Uint8ClampedArray, o: number): number => (data[o]! * 299 + data[o + 1]! * 587 + data[o + 2]! * 114) / 1000;
/** 相邻模块接缝的四种端口组合，顺序与匹配优先级一致：0=exit 1=entry。 */
const SEAM_PORT_PAIRS = [[0, 1], [1, 0], [0, 0], [1, 1]] as const;

function joinedSeams(layout: TrackLayout): JoinedSeam[] {
  const cached = joinedSeamsCache.get(layout);
  if (cached) return cached;
  // 布局可能来自损坏的导入/持久化数据；模块容器不是数组时按没有接缝处理，
  // 否则下面的 length/索引会抛 TypeError 中断整张画布重绘。
  const pieces = Array.isArray(layout?.pieces) ? layout.pieces : [];
  const seams: JoinedSeam[] = [];
  for (let i = 0; i + 1 < pieces.length; i++) {
    const from = pieces[i]!;
    const to = pieces[i + 1]!;
    if (!from.def || !to.def) continue;
    for (let pairIndex = 0; pairIndex < SEAM_PORT_PAIRS.length; pairIndex++) {
      const [fromPort, toPort] = SEAM_PORT_PAIRS[pairIndex]!;
      const a = fromPort === 0 ? from.exit : from.entry;
      const b = toPort === 0 ? to.exit : to.entry;
      // 损坏/旧版布局可能缺少端口容器；直接读取 a.x 会抛 TypeError 中断整张赛道渲染。
      if (!a || !b) continue;
      if (![a.x, a.y, a.heading, b.x, b.y, b.heading].every(Number.isFinite)) continue;
      // 坐标或朝向被损坏时不能参与接缝混合：非有限值会通过距离判断，
      // 随后生成 NaN 像素坐标并让 getImageData 抛错，整张赛道渲染失败。
      const seamDx = a.x - b.x;
      const seamDy = a.y - b.y;
      if (seamDx * seamDx + seamDy * seamDy > 0.05 * 0.05) continue;
      const straight = Math.abs(normalizeAngle(a.heading - b.heading));
      const reversed = Math.abs(normalizeAngle(a.heading - (b.heading + 180)));
      if (Math.min(straight, reversed) > 1) continue;
      const rad = (a.heading * Math.PI) / 180;
      const ax = Math.cos(rad);
      const ay = Math.sin(rad);
      seams.push({ x: a.x, y: a.y, ax, ay, bx: -ay, by: ax });
      break;
    }
  }
  joinedSeamsCache.set(layout, seams);
  return seams;
}

/** 供导出取景复用已缓存的标准平面布局，避免与 drawTrack 重复求解。 */
export function getPlanLayout(layout: TrackLayout): KLLayout {
  const cached = planLayoutCache.get(layout);
  if (cached) return cached;
  const solved = buildTrackLayout(layout, PLAN_CATALOG);
  planLayoutCache.set(layout, solved);
  return solved;
}

export interface PlanPieceGeometry {
  center: { x: number; y: number };
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

const planPieceGeometryCache = new WeakMap<TrackLayout, Map<string, PlanPieceGeometry>>();

function finitePlanPoint(point: { x: number; y: number } | undefined): boolean {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function fallbackPieceGeometry(piece: TrackLayout["pieces"][number]): PlanPieceGeometry {
  const bounds = { ...piece.bounds };
  const finiteBounds = Number.isFinite(bounds.minX) && Number.isFinite(bounds.minY)
    && Number.isFinite(bounds.maxX) && Number.isFinite(bounds.maxY);
  // 核心布局可能来自损坏/旧版数据；中心线容器非数组时按无采样处理，
  // 锚点退回包围盒中心，避免读取 length/下标时抛错让难点标注整块渲染失败。
  const centerline = piece?.samples?.centerline;
  const middle = Array.isArray(centerline) ? centerline[Math.floor(centerline.length / 2)] : undefined;
  // 核心布局的中心线采样可能带 z/heading 等扩展字段；只接受几何分量均有限的点，
  // 否则退回包围盒中心，保证锚点落在有效 bounds 内。
  const center = finiteBounds && finitePlanPoint(middle) && middle
    ? { x: middle.x, y: middle.y }
    : finiteBounds
      ? { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }
      : { x: 0, y: 0 };
  return { center, bounds };
}

/**
 * 与 2D 绘制和命中检测共用 plan footprint 几何：中心取中线中点，包围盒取边界与中线。
 * 没有数据库映射的模块回退到核心布局几何，避免标注找不到锚点。
 */
export function getPlanPieceGeometry(layout: TrackLayout): Map<string, PlanPieceGeometry> {
  const cached = planPieceGeometryCache.get(layout);
  if (cached) return cached;

  const solved = getPlanLayout(layout);
  const moduleById = new Map(solved.modules.map((module) => [module.id, module]));
  const geometry = new Map<string, PlanPieceGeometry>();

  // 损坏的布局容器按没有模块处理，让标注绘制退化为空但不中断整张画布。
  const pieces = Array.isArray(layout?.pieces) ? layout.pieces : [];
  for (const piece of pieces) {
    const uid = piece.piece.uid;
    const module = moduleById.get(uid);
    // 求解结果可能来自损坏/旧版数据；中心线容器不是数组时按没有中点处理，避免 length/下标抛错。
    const planCenterline = module && Array.isArray(module.centerline) ? module.centerline : null;
    const planMiddle = planCenterline?.[Math.floor(planCenterline.length / 2)];
    if (module && planMiddle && finitePlanPoint(planMiddle)) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const include = (point: KLPoint) => {
        if (!finitePlanPoint(point)) return;
        const x = point.x / CM_TO_UNITS;
        const y = point.y / CM_TO_UNITS;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      };
      for (const point of planCenterline!) include(point);
      // 边界数组里的单项也可能损坏；忽略坏项，保留其余有限轮廓，避免标注渲染整张失败。
      if (Array.isArray(module.boundaries)) {
        for (const boundary of module.boundaries) {
          if (!Array.isArray(boundary)) continue;
          for (const point of boundary) include(point);
        }
      }
      if (Number.isFinite(minX)) {
        geometry.set(uid, {
          center: { x: planMiddle.x / CM_TO_UNITS, y: planMiddle.y / CM_TO_UNITS },
          bounds: { minX, minY, maxX, maxY },
        });
        continue;
      }
    }
    geometry.set(uid, fallbackPieceGeometry(piece));
  }

  planPieceGeometryCache.set(layout, geometry);
  return geometry;
}

function getDefaultLayout(layout: TrackLayout): KLLayout {
  const cached = layoutCache.get(layout);
  if (cached) return cached;
  const solved = buildTrackLayout(layout);
  layoutCache.set(layout, solved);
  return solved;
}

const FAMILY_FILL: Record<string, string> = {
  base: "#e2e8f0",
  slope: "#fde68a",
  bank: "#fdba74",
  wave: "#bbf7d0",
  twist: "#bfdbfe",
  changer: "#e9d5ff",
  cliff: "#fecaca",
};

/**
 * 江门四驱联盟在 2D 绘制中按 `databaseShape.lanes` 的局部高度调用 surfaceColor。
 * 这里给每个模块补一份带世界基准高度的 databaseShape，绘制时临时接管取色：
 * 每个顶点的 z 是该点相对入口的局部高度，加上板块入口的世界海拔后得到
 * 「每点真实海拔」，再映射到项目自己的连续渐变。横坡件在标准足迹模式下
 * 已按江门四驱联盟 visualBank 重建为整体倾斜平面高度（z 只随行进方向变化），
 * 因此不会出现内外侧色带。绘制结束立刻恢复，不影响 3D 视图和 Canvas 画法。
 */
type PaintShape = {
  key?: string;
  kind?: string;
  worldBaseZ?: number;
};
type SurfaceColorFn = (shape: PaintShape, z: number, t: number) => string;

const colorModule = surfaceColors as unknown as { surfaceColor: SurfaceColorFn };

const heightLayoutCache = new WeakMap<KLLayout, KLLayout>();

export function withWorldBaseZ(layout: KLLayout): KLLayout {
  const cached = heightLayoutCache.get(layout);
  if (cached) return cached;
  // 横坡弯道在昆仑场景里由 visualBank 整体抬升，下游模块随之被抬高；求解层的高度传播
  // 不感知这一步，仍按横坡件的 elevation 首末等高算。取色必须与 3D/Canvas 看到的真实
  // 高度一致，否则同一段直道 2D 是 106 mm 的浅黄、3D 却是 412 mm 的橙色，颜色不连续。
  // 因此取视觉层变换后的入口海拔作为取色基准，几何仍用求解层。
  const visual = prepareVisualLayout(layout);
  // laneIndex -> 视觉网格（含 visualBank 抬升、alignChain 对齐后的真实高度）
  const meshByModule = new Map<string, Array<{ left: Array<{ z: number }>; right: Array<{ z: number }> }>>();
  for (let meshIndex = 0; meshIndex < visual.meshes.length; meshIndex++) {
    const mesh = visual.meshes[meshIndex]!;
    let list = meshByModule.get(mesh.moduleId);
    if (!list) {
      list = [];
      meshByModule.set(mesh.moduleId, list);
    }
    list[mesh.laneIndex] = mesh as never;
  }
  const heightModules = new Array<KLLayout["modules"][number]>(layout.modules.length);
  for (let moduleIndex = 0; moduleIndex < layout.modules.length; moduleIndex++) {
    const module = layout.modules[moduleIndex]!;
      const shape = module.databaseShape;
      if (!shape) {
        heightModules[moduleIndex] = module;
        continue;
      }
      const meshes = meshByModule.get(module.id);
      const originZ = shape.originZ ?? 0;
      // 把每条车道顶点的 z 改写为视觉几何的真实高度，绘制器按 z 逐车道逐段取色。
      // 只在视觉网格高度有效（有限、非负）且采样数匹配时改写，避免反接单独预览的
      // 负高度或异常模块被写成地面白；其余模块沿用数据库原值。
      const lanes = new Array<(typeof shape.lanes)[number]>(shape.lanes.length);
      for (let laneIndex = 0; laneIndex < shape.lanes.length; laneIndex++) {
        const lane = shape.lanes[laneIndex]!;
        const mesh = meshes?.[laneIndex];
        const n = lane.left.length;
        if (!mesh || mesh.left.length !== n || mesh.right.length !== n) {
          const left = new Array(n);
          const right = new Array(n);
          for (let index = 0; index < n; index++) {
            left[index] = lane.left[index]!;
            right[index] = lane.right[index]!;
          }
          lanes[laneIndex] = { left, right };
          continue;
        }
        const heightOf = (side: "left" | "right", index: number): number | null => {
          const z = mesh[side][index]!.z / MM_TO_UNITS - originZ;
          return Number.isFinite(z) && z >= -0.01 ? z : null;
        };
         const leftZ = new Array<number | null>(n);
         const rightZ = new Array<number | null>(n);
         let invalid = false;
         for (let index = 0; index < n; index++) {
           leftZ[index] = heightOf("left", index);
           rightZ[index] = heightOf("right", index);
           if (leftZ[index] === null || rightZ[index] === null) invalid = true;
         }
         if (invalid) {
          const left = new Array(n);
          const right = new Array(n);
          for (let index = 0; index < n; index++) {
            left[index] = lane.left[index]!;
            right[index] = lane.right[index]!;
          }
          lanes[laneIndex] = { left, right };
          continue;
        }
         const left = new Array(n);
         const right = new Array(n);
         for (let index = 0; index < n; index++) {
           left[index] = { ...lane.left[index]!, z: leftZ[index]! * MM_TO_UNITS };
           right[index] = { ...lane.right[index]!, z: rightZ[index]! * MM_TO_UNITS };
         }
         lanes[laneIndex] = { left, right };
      }
      heightModules[moduleIndex] = {
        ...module,
        databaseShape: {
          ...shape,
          // 江门四驱联盟按车道对象弱引用缓存逐段颜色，换一份对象才能用新的取色函数重算
          lanes,
          worldBaseZ: 0,
        } as KLCatalogDef["databaseShape"],
      };
  }
  const result: KLLayout = {
    ...layout,
    modules: heightModules,
  };
  heightLayoutCache.set(layout, result);
  return result;
}

function withHeightSurfaceColor<T>(draw: () => T): T {
  const original = colorModule.surfaceColor;
  colorModule.surfaceColor = (shape, z, t) => {
    // 起跑线彩虹、断崖红色是语义标识，保持江门四驱联盟原样
    if (shape.key === "start" || shape.kind === "cliff") return original(shape, z, t);
    // z 已由适配层改写为视觉几何对应顶点的真实高度（含横向车道差与行进方向抬升），
    // 直接映射：斜面沿高度渐变、各车道高低不同，与 3D/Canvas 完全一致。
    return heightColor((shape.worldBaseZ ?? 0) + z);
  };
  try {
    return draw();
  } finally {
    colorModule.surfaceColor = original;
  }
}

function familyCatalog(layout: TrackLayout): Record<string, KLCatalogDef> {
  const cached = familyCatalogCache.get(layout);
  if (cached) return cached;
  const tones = new Map<string, string>();
  const pieces = Array.isArray(layout?.pieces) ? layout.pieces : [];
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    const id = piece.def?.kunlunId ?? (piece.def && kunlunMatch(piece.def.id)?.id);
    if (id && piece.def?.tone) tones.set(id, piece.def.tone);
  }
  const result: Record<string, KLCatalogDef> = {};
  const catalogEntries = Object.entries(TRACK_CATALOG);
  for (let entryIndex = 0; entryIndex < catalogEntries.length; entryIndex++) {
    const [id, def] = catalogEntries[entryIndex]!;
    const tone = tones.get(id) ?? "base";
    const shape = def.databaseShape;
    result[id] = {
      ...def,
      databaseShape: { ...shape, heightColor: false, color: FAMILY_FILL[tone] ?? FAMILY_FILL.base },
    } as KLCatalogDef;
  }
  familyCatalogCache.set(layout, result);
  return result;
}

/**
 * 江门画法会给每个模块单独描边，顺序拼接处即使端口精确重合，仍会留下一条横向端盖线。
 * 这里在绘制完成后按相邻端口的公共切线取样两侧颜色，把这条线融掉；只处理数组相邻且
 * 端口重合、朝向共线的接缝，不碰断开或转向的端口。
 */
function blendJoinedSeams(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
): void {
  // 当前编辑器画布是五轨；三轨只在数据模型里保留，渲染器仍按五轨宽度绘制
  const halfWidth = (TRACK_WIDTH[5] / 2) * camera.scale * dpr;
  const band = 3 * dpr;
  const reach = 7 * dpr;
  const seamRadius = Math.ceil(halfWidth + reach + 4);
  const halfWidthInner = halfWidth - 2;

  const seams = joinedSeams(layout);
  if (seams.length === 0) return;

  const canvasWidth = ctx.canvas.width;
  const canvasHeight = ctx.canvas.height;
  for (let seamIndex = 0; seamIndex < seams.length; seamIndex++) {
    const { x, y, ax, ay, bx, by } = seams[seamIndex]!;
    // 端口坐标是厘米，按当前相机投影到设备像素
    const cx = Math.round((size.width / 2 + (x - camera.x) * camera.scale) * dpr);
    const cy = Math.round((size.height / 2 + (y - camera.y) * camera.scale) * dpr);
    const left = Math.max(0, cx - seamRadius);
    const top = Math.max(0, cy - seamRadius);
    const right = Math.min(canvasWidth, cx + seamRadius + 1);
    const bottom = Math.min(canvasHeight, cy + seamRadius + 1);
    if (right <= left || bottom <= top) continue;
    const reachAx = reach * ax;
    const reachAy = reach * ay;
    const image = ctx.getImageData(left, top, right - left, bottom - top);

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const u = dx * ax + dy * ay;
        const v = dx * bx + dy * by;
        if (Math.abs(u) > band || Math.abs(v) > halfWidthInner) continue;
        const o = ((y - top) * image.width + (x - left)) * 4;
        const vbx = v * bx;
        const vby = v * by;
        const loX = Math.round(cx - reachAx + vbx);
        const loY = Math.round(cy - reachAy + vby);
        const roX = Math.round(cx + reachAx + vbx);
        const roY = Math.round(cy + reachAy + vby);
        if (loX < left || loX >= right || loY < top || loY >= bottom) continue;
        if (roX < left || roX >= right || roY < top || roY >= bottom) continue;
        const lo = ((loY - top) * image.width + (loX - left)) * 4;
        const ro = ((roY - top) * image.width + (roX - left)) * 4;
        const center = seamLuminance(image.data, o);
        if (center >= Math.min(seamLuminance(image.data, lo), seamLuminance(image.data, ro)) - 18) continue;
        for (let c = 0; c < 3; c++) image.data[o + c] = (image.data[lo + c]! + image.data[ro + c]!) / 2;
      }
    }
    ctx.putImageData(image, left, top);
  }
}

/** 每帧绘制参数容器：闭包读取可变标量，容器与数组跨帧复用，避免热路径分配。 */
const transformState = { originX: 0, originY: 0, centerX: 0, centerY: 0, scale: 1 };
const transformScratch: KLTransform = {
  scale: 1,
  toScreen: (point) => ({ x: transformState.originX + point.x * transformState.scale, y: transformState.originY + point.y * transformState.scale }),
  writeScreen: (point, out) => {
    out.x = transformState.originX + point.x * transformState.scale;
    out.y = transformState.originY + point.y * transformState.scale;
  },
  toWorld: (point) => ({
    x: (point.x - transformState.centerX) / transformState.scale,
    y: (point.y - transformState.centerY) / transformState.scale,
  }),
};
const drawViewportScratch = { x: 0, y: 0 };
const replacementIdsScratch: string[] = [];
/** 2D 绘制选项跨帧复用：drawTrack2D 同步消费后立即返回，不持有该对象。 */
const drawOptionsScratch: {
  transform: typeof transformScratch;
  zoom: number;
  viewport: typeof drawViewportScratch;
  showGrid: boolean;
  showConnections: boolean;
  showDifficultyLabels: boolean;
  overlay: boolean;
  emptyState: boolean;
  replacementTargetIds: string[];
  selectedModuleId: string;
} = {
  transform: transformScratch,
  zoom: 1,
  viewport: drawViewportScratch,
  showGrid: true,
  showConnections: false,
  showDifficultyLabels: false,
  overlay: false,
  emptyState: false,
  replacementTargetIds: replacementIdsScratch,
  selectedModuleId: "",
};

/**
 * 江门坐标原点相对画布左上角的偏移（CSS 像素）。
 *
 * camera.x/y 与 fitCamera 的 bounds 一样是厘米，camera.scale 是 px/cm；
 * 江门几何是 KM 单位（1 cm = CM_TO_UNITS），换算在 transformState.scale 里完成。
 * 原点偏移必须直接用 px/cm，否则非世界原点的零件会被整体平移并被画布裁掉。
 */
export function jiangmenOrigin(camera: Camera, size: ScreenSize): { x: number; y: number } {
  // 相机/视口可能来自异常持久化状态；非有限分量会让原点变成 NaN/Infinity，
  // 进而把整条赛道平移到画布外。与相机模块保持一致：非法值按安全默认处理。
  const scale = Number.isFinite(camera?.scale) ? camera.scale : 0;
  const centerX = Number.isFinite(camera?.x) ? camera.x : 0;
  const centerY = Number.isFinite(camera?.y) ? camera.y : 0;
  const width = Number.isFinite(size?.width) ? size.width : 0;
  const height = Number.isFinite(size?.height) ? size.height : 0;
  return {
    x: width / 2 - centerX * scale,
    y: height / 2 - centerY * scale,
  };
}

export function drawJiangmenTrack2D(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  input: JiangmenDrawInput = {},
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const klLayout = input.planFootprint ? getPlanLayout(layout) : getDefaultLayout(layout);
  const drawCatalog = input.planFootprint ? PLAN_CATALOG : TRACK_CATALOG;

  const halfWidth = size.width / 2;
  const halfHeight = size.height / 2;
  const scale = camera.scale / CM_TO_UNITS;
  const { x: originX, y: originY } = jiangmenOrigin(camera, size);
  // 江门四驱联盟原生 2D 坐标系 y 向下（toScreen: y = u + p.y·f）。编辑器世界坐标 y 也按江门四驱联盟方向
  // 解释，因此这里直接用正号映射，保证 2D 与 Canvas（江门四驱联盟 3D 投影）手性一致，
  // 彩虹换道器等非对称零件的贴地车道不会因多翻一次 y 而跑到另一侧。
  transformState.originX = originX;
  transformState.originY = originY;
  transformState.centerX = halfWidth;
  transformState.centerY = halfHeight;
  transformState.scale = scale;
  transformScratch.scale = scale;
  replacementIdsScratch.length = 0;
  if (input.selectedUids) {
    for (let uidIndex = 0; uidIndex < input.selectedUids.length; uidIndex++) replacementIdsScratch.push(input.selectedUids[uidIndex]!);
  }

  const heightMode = input.colorMode !== "family";
  const gridStepCm = normalizeGridStep(input.gridStep ?? 10);
  // 网格步长是厘米、相机 scale 是 px/cm；这里直接乘即可。江门内部单位换算只用于
  // 几何 transform，网格线是在屏幕像素里画的，再除以 CM_TO_UNITS 会把间距缩小 1.2 倍。
  const gridStepPx = gridStepCm * camera.scale;
  // 江门绘制器按屏幕像素画装饰网格；这里把仓库的厘米步长换算成当前缩放下的像素间距。
  // 小于 10px 时直接隐藏，避免高密度网格把赛道淹掉。
  const customGrid = input.gridStep !== undefined;
  const showGrid = (input.showGrid ?? true) && gridStepPx >= 10;
  drawOptionsScratch.zoom = camera.scale;
  // 自定义步长时由本文件在赛道绘制后覆盖网格；关闭原生装饰网格避免双层网格。
  drawOptionsScratch.showGrid = customGrid ? false : showGrid;
  drawOptionsScratch.selectedModuleId = input.selectedUid ?? "";
  const draw = () => drawTrack2D(
    ctx,
    size.width,
    size.height,
    heightMode ? withWorldBaseZ(klLayout) : klLayout,
    heightMode ? drawCatalog : familyCatalog(layout),
    drawOptionsScratch,
  );

  if (heightMode) withHeightSurfaceColor(draw);
  else draw();

  if (showGrid && input.gridStep !== undefined) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    const originX = size.width / 2 - camera.x * camera.scale;
    const originY = size.height / 2 - camera.y * camera.scale;
    const startX = ((originX % gridStepPx) + gridStepPx) % gridStepPx;
    const startY = ((originY % gridStepPx) + gridStepPx) % gridStepPx;
    ctx.beginPath();
    for (let x = startX; x <= size.width; x += gridStepPx) {
      const lineX = Math.round(x) + 0.5;
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, size.height);
    }
    for (let y = startY; y <= size.height; y += gridStepPx) {
      const lineY = Math.round(y) + 0.5;
      ctx.moveTo(0, lineY);
      ctx.lineTo(size.width, lineY);
    }
    ctx.stroke();
    ctx.restore();
  }

  blendJoinedSeams(ctx, layout, camera, size, dpr);
}
