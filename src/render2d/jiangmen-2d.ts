import { isPortConnected, normalizeAngle, TRACK_WIDTH, type TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { drawTrack2D, type KLCatalogDef, type KLLayout } from "@/jiangmen";
import type { KLTransform } from "@/jiangmen/types";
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
const connectedSeamsCache = new WeakMap<TrackLayout, boolean[]>();
const seamNormalsCache = new WeakMap<TrackLayout, Array<{ px: number; py: number } | null>>();

/** 接缝的静态几何：端口位置与切线方向只依赖布局，相机变化只影响屏幕中心。 */
type JoinedSeam = { x: number; y: number; ax: number; ay: number; bx: number; by: number };
const joinedSeamsCache = new WeakMap<TrackLayout, JoinedSeam[]>();
const PORT_ENDS = ["entry", "exit"] as const;
/** 可选网格步长（厘米），网格模式下每帧查找，提为模块常量免重复分配。 */
const GRID_STEPS = [1, 5, 10, 20, 50, 100];

function joinedSeams(layout: TrackLayout): JoinedSeam[] {
  const cached = joinedSeamsCache.get(layout);
  if (cached) return cached;
  const pieces = layout.pieces;
  const seams: JoinedSeam[] = [];
  for (let i = 0; i + 1 < pieces.length; i++) {
    const from = pieces[i]!;
    const to = pieces[i + 1]!;
    if (!from.def || !to.def) continue;
    const pairs = [
      [from.exit, to.entry],
      [from.entry, to.exit],
      [from.exit, to.exit],
      [from.entry, to.entry],
    ] as const;
    for (const [a, b] of pairs) {
      if (Math.hypot(a.x - b.x, a.y - b.y) > 0.05) continue;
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

function getDefaultLayout(layout: TrackLayout): KLLayout {
  const cached = layoutCache.get(layout);
  if (cached) return cached;
  const solved = buildTrackLayout(layout);
  layoutCache.set(layout, solved);
  return solved;
}

/** 连接判定只依赖布局几何；相机/选中变化会重绘，但无需重复 O(n²) 扫描所有端口。 */
function connectedSeams(layout: TrackLayout): boolean[] {
  const cached = connectedSeamsCache.get(layout);
  if (cached) return cached;
  const pieces = layout.pieces;
  const seams: boolean[] = [];
  for (let index = 0; index < pieces.length; index++) {
    seams.push(
      isPortConnected(pieces, index, "entry"),
      isPortConnected(pieces, index, "exit"),
    );
  }
  connectedSeamsCache.set(layout, seams);
  return seams;
}

/** 每个端口的接缝法向偏移只依赖布局；绘制每帧投影时复用，避免重复三角函数。 */
function seamNormals(layout: TrackLayout, halfWidth: number): Array<{ px: number; py: number } | null> {
  const cached = seamNormalsCache.get(layout);
  if (cached) return cached;
  const normals: Array<{ px: number; py: number } | null> = [];
  for (const piece of layout.pieces) {
    for (const port of [piece.entry, piece.exit]) {
      const rad = (port.heading * Math.PI) / 180;
      normals.push({ px: -Math.sin(rad) * halfWidth, py: Math.cos(rad) * halfWidth });
    }
  }
  seamNormalsCache.set(layout, normals);
  return normals;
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

const heightLayoutCache = new WeakMap<KLLayout, WeakMap<object, KLLayout>>();

export function withWorldBaseZ(layout: KLLayout, catalog: Record<string, KLCatalogDef>): KLLayout {
  let byCatalog = heightLayoutCache.get(layout);
  if (!byCatalog) {
    byCatalog = new WeakMap();
    heightLayoutCache.set(layout, byCatalog);
  }
  const cached = byCatalog.get(catalog);
  if (cached) return cached;
  // 横坡弯道在昆仑场景里由 visualBank 整体抬升，下游模块随之被抬高；求解层的高度传播
  // 不感知这一步，仍按横坡件的 elevation 首末等高算。取色必须与 3D/Canvas 看到的真实
  // 高度一致，否则同一段直道 2D 是 106 mm 的浅黄、3D 却是 412 mm 的橙色，颜色不连续。
  // 因此取视觉层变换后的入口海拔作为取色基准，几何仍用求解层。
  const visual = prepareVisualLayout(layout, catalog);
  // laneIndex -> 视觉网格（含 visualBank 抬升、alignChain 对齐后的真实高度）
  const meshByModule = new Map<string, Array<{ left: Array<{ z: number }>; right: Array<{ z: number }> }>>();
  for (const mesh of visual.meshes) {
    const list = meshByModule.get(mesh.moduleId) ?? [];
    list[mesh.laneIndex] = mesh as never;
    meshByModule.set(mesh.moduleId, list);
  }
  const result: KLLayout = {
    ...layout,
    modules: layout.modules.map((module) => {
      const shape = module.databaseShape;
      if (!shape) return module;
      const meshes = meshByModule.get(module.id);
      const originZ = shape.originZ ?? 0;
      // 把每条车道顶点的 z 改写为视觉几何的真实高度，绘制器按 z 逐车道逐段取色。
      // 只在视觉网格高度有效（有限、非负）且采样数匹配时改写，避免反接单独预览的
      // 负高度或异常模块被写成地面白；其余模块沿用数据库原值。
      const lanes = shape.lanes.map((lane, laneIndex) => {
        const mesh = meshes?.[laneIndex];
        const n = lane.left.length;
        if (!mesh || mesh.left.length !== n || mesh.right.length !== n) {
          return { left: [...lane.left], right: [...lane.right] };
        }
        const heightOf = (side: "left" | "right", index: number): number | null => {
          const z = mesh[side][index]!.z / MM_TO_UNITS - originZ;
          return Number.isFinite(z) && z >= -0.01 ? z : null;
        };
        const leftZ = lane.left.map((_, i) => heightOf("left", i));
        const rightZ = lane.right.map((_, i) => heightOf("right", i));
        if (leftZ.some((z) => z === null) || rightZ.some((z) => z === null)) {
          return { left: [...lane.left], right: [...lane.right] };
        }
        return {
          left: lane.left.map((point, i) => ({ ...point, z: leftZ[i]! * MM_TO_UNITS })),
          right: lane.right.map((point, i) => ({ ...point, z: rightZ[i]! * MM_TO_UNITS })),
        };
      });
      return {
        ...module,
        databaseShape: {
          ...shape,
          // 江门四驱联盟按车道对象弱引用缓存逐段颜色，换一份对象才能用新的取色函数重算
          lanes,
          worldBaseZ: 0,
        } as KLCatalogDef["databaseShape"],
      };
    }),
  };
  byCatalog.set(catalog, result);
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
  for (const piece of layout.pieces) {
    const id = piece.def?.kunlunId ?? (piece.def && kunlunMatch(piece.def.id)?.id);
    if (id && piece.def?.tone) tones.set(id, piece.def.tone);
  }
  const result = Object.fromEntries(
    Object.entries(TRACK_CATALOG).map(([id, def]) => {
      const tone = tones.get(id) ?? "base";
      const shape = def.databaseShape;
      return [
        id,
        {
          ...def,
          databaseShape: { ...shape, heightColor: false, color: FAMILY_FILL[tone] ?? FAMILY_FILL.base },
        } as KLCatalogDef,
      ];
    }),
  );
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

  const seams = joinedSeams(layout);
  if (seams.length === 0) return;

  const canvasWidth = ctx.canvas.width;
  const canvasHeight = ctx.canvas.height;
  for (const { x, y, ax, ay, bx, by } of seams) {
    // 端口坐标是厘米，按当前相机投影到设备像素
    const cx = Math.round((size.width / 2 + (x - camera.x) * camera.scale) * dpr);
    const cy = Math.round((size.height / 2 + (y - camera.y) * camera.scale) * dpr);
    const left = Math.max(0, cx - seamRadius);
    const top = Math.max(0, cy - seamRadius);
    const right = Math.min(canvasWidth, cx + seamRadius + 1);
    const bottom = Math.min(canvasHeight, cy + seamRadius + 1);
    if (right <= left || bottom <= top) continue;
    const image = ctx.getImageData(left, top, right - left, bottom - top);
    const luminance = (o: number) => (image.data[o]! * 299 + image.data[o + 1]! * 587 + image.data[o + 2]! * 114) / 1000;

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const u = dx * ax + dy * ay;
        const v = dx * bx + dy * by;
        if (Math.abs(u) > band || Math.abs(v) > halfWidth - 2) continue;
        const o = ((y - top) * image.width + (x - left)) * 4;
        const loX = Math.round(cx - reach * ax + v * bx);
        const loY = Math.round(cy - reach * ay + v * by);
        const roX = Math.round(cx + reach * ax + v * bx);
        const roY = Math.round(cy + reach * ay + v * by);
        if (loX < left || loX >= right || loY < top || loY >= bottom) continue;
        if (roX < left || roX >= right || roY < top || roY >= bottom) continue;
        const lo = ((loY - top) * image.width + (loX - left)) * 4;
        const ro = ((roY - top) * image.width + (roX - left)) * 4;
        const center = luminance(o);
        if (center >= Math.min(luminance(lo), luminance(ro)) - 18) continue;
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
  const originX = halfWidth - camera.x * scale;
  const originY = halfHeight - camera.y * scale;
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
    for (const uid of input.selectedUids) replacementIdsScratch.push(uid);
  }

  const heightMode = input.colorMode !== "family";
  const gridStepCm = GRID_STEPS.find((step) => step === input.gridStep) ?? 10;
  const gridStepPx = (gridStepCm / CM_TO_UNITS) * camera.scale;
  // 江门绘制器按屏幕像素画装饰网格；这里把仓库的厘米步长换算成当前缩放下的像素间距。
  // 小于 10px 时直接隐藏，避免高密度网格把赛道淹掉。
  const customGrid = input.gridStep !== undefined;
  const showGrid = (input.showGrid ?? true) && gridStepPx >= 10;
  const draw = () => drawTrack2D(
    ctx,
    size.width,
    size.height,
    heightMode ? withWorldBaseZ(klLayout, drawCatalog) : klLayout,
    heightMode ? drawCatalog : familyCatalog(layout),
    {
      transform: transformScratch,
      zoom: camera.scale,
      viewport: drawViewportScratch,
      // 自定义步长时由本文件在赛道绘制后覆盖网格；关闭原生装饰网格避免双层网格。
      showGrid: customGrid ? false : showGrid,
      showConnections: false,
      showDifficultyLabels: false,
      overlay: false,
      emptyState: false,
      replacementTargetIds: replacementIdsScratch,
      selectedModuleId: input.selectedUid ?? "",
    },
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
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, size.height);
    }
    for (let y = startY; y <= size.height; y += gridStepPx) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(size.width, Math.round(y) + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  blendJoinedSeams(ctx, layout, camera, size, dpr);
  drawModuleSeams(ctx, layout, camera, size, dpr);
}

/**
 * 在已连接端口处画模块分界线。
 *
 * 江门绘制器逐模块独立填充，端口精确对接后车道线连续，看不出模块边界。
 * 这里在所有绘制完成后，按已连接端口的中心与赛道半宽补一条横跨五轨的线，
 * 让「接上了」和「哪里是接缝」同时可见。只画已连接端口，断开的末端不画。
 */
function drawModuleSeams(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
): void {
  const pieces = layout.pieces;
  const seams = connectedSeams(layout);
  const half = TRACK_WIDTH[5] / 2;
  const normals = seamNormals(layout, half);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = "#8F8C86";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const originX = size.width / 2 - camera.x * camera.scale;
  const originY = size.height / 2 - camera.y * camera.scale;
  const scale = camera.scale;
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    if (!piece.def || piece.samples.outline.length === 0) continue;
    for (const end of PORT_ENDS) {
      const endIndex = i * 2 + (end === "entry" ? 0 : 1);
      if (!seams[endIndex]) continue;
      const port = end === "entry" ? piece.entry : piece.exit;
      const normal = normals[endIndex]!;
      const px = normal.px;
      const py = normal.py;
      const centerX = originX + port.x * scale;
      const centerY = originY + port.y * scale;
      ctx.moveTo(centerX + px * scale, centerY + py * scale);
      ctx.lineTo(centerX - px * scale, centerY - py * scale);
    }
  }
  ctx.stroke();
}
