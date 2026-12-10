import { CLOSE_TOLERANCE, normalizeAngle, PORT_JOIN_DISTANCE, TRACK_WIDTH, type TrackLayout } from "@/core/geom";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { drawTrack2D, type KLCatalogDef, type KLLayout } from "@/jiangmen";
import { buildTrackLayout, TRACK_CATALOG, CM_TO_UNITS, MM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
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
  colorMode?: "family" | "height";
  /** 使用标准平面足迹（图鉴、缩略图与编辑器 2D 画布均已启用） */
  planFootprint?: boolean;
}

const layoutCache = new WeakMap<TrackLayout, KLLayout>();
const planLayoutCache = new WeakMap<TrackLayout, KLLayout>();
const familyCatalogCache = new WeakMap<TrackLayout, Record<string, KLCatalogDef>>();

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

function withWorldBaseZ(layout: KLLayout): KLLayout {
  const cached = heightLayoutCache.get(layout);
  if (cached) return cached;
  const result: KLLayout = {
    ...layout,
    modules: layout.modules.map((module) => ({
      ...module,
      databaseShape: module.databaseShape
        ? ({
            ...module.databaseShape,
            // 江门四驱联盟按车道对象弱引用缓存逐段颜色，换一份对象才能用新的取色函数重算
            lanes: module.databaseShape.lanes.map((lane) => ({
              left: [...lane.left],
              right: [...lane.right],
            })),
            // 江门四驱联盟给 z 已含 databaseShape.originZ。只有模块被垫到高于自身基准时才补差值；
            // 瀑布坡(originZ=450)放在赛道 450mm 处补偿为 0，保持 450→0 的下坡渐变，
            // 单模型放地面时也不会被减成负高度。
            worldBaseZ: Math.max(0, (module.inlet.z ?? 0) / MM_TO_UNITS - (module.databaseShape?.originZ ?? 0)),
          } as KLCatalogDef["databaseShape"])
        : undefined,
    })),
  };
  heightLayoutCache.set(layout, result);
  return result;
}

function withHeightSurfaceColor<T>(draw: () => T): T {
  const original = colorModule.surfaceColor;
  colorModule.surfaceColor = (shape, z, t) => {
    // 起跑线彩虹、断崖红色是语义标识，保持江门四驱联盟原样
    if (shape.key === "start" || shape.kind === "cliff") return original(shape, z, t);
    // 每点真实海拔 = 模块入口世界海拔 + 该点相对入口的局部高度。
    // 标准足迹模式下横坡件的 z 已按江门四驱联盟 visualBank 重算为整体倾斜平面高度
    // （只随沿行进方向的位置变化）；坡道的 z 同样是沿行进方向的抬升。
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
 * 一对已连接的端口：间隙（厘米）与公共行进方向（度）。
 * 江门画法给每个模块单独描边；端口精确重合时留下端盖线，端口有几厘米间隙时
 * 画布上留下白色断口。两种都属于「逻辑已连接、视觉没接上」，绘制后统一处理。
 */
export interface JoinedSeam {
  /** 两个端口的中点（厘米） */
  x: number;
  y: number;
  /** 端口间距（厘米），0 表示完全重合 */
  gap: number;
  /** 公共行进方向（度），取 a 端朝向，必要时翻 180° 对齐 b */
  heading: number;
}

/**
 * 找出所有逻辑上已连接、需要视觉弥合的端口对。
 *
 * 只在端口间距 ≤ PORT_JOIN_DISTANCE（与 isPortConnected / 闭合判定同一容差）、
 * 高度接近、行进方向共线（≤ CLOSE_TOLERANCE.heading）时才算接缝；真正断开或
 * 转向的端口一律跳过。同向对接取 a.exit→b.entry，反向对接（闭环首尾两块入口/出口
 * 相接）取 a.exit→b.exit 等组合，只要朝向共线即可。
 */
export function findJoinedSeams(layout: TrackLayout): JoinedSeam[] {
  const pieces = layout.pieces.filter((piece) => piece.def && piece.samples.outline.length > 0);
  const seams: JoinedSeam[] = [];
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i]!;
      const b = pieces[j]!;
      const candidates = [
        [a.exit, b.entry],
        [a.exit, b.exit],
        [a.entry, b.exit],
        [a.entry, b.entry],
      ] as const;
      for (const [pa, pb] of candidates) {
        const gap = Math.hypot(pa.x - pb.x, pa.y - pb.y);
        if (gap > PORT_JOIN_DISTANCE) continue;
        if (Math.abs(pa.z - pb.z) > CLOSE_TOLERANCE.height) continue;
        const straight = Math.abs(normalizeAngle(pa.heading - pb.heading));
        const reversed = Math.abs(normalizeAngle(pa.heading - (pb.heading + 180)));
        const headingDiff = Math.min(straight, reversed);
        if (headingDiff > CLOSE_TOLERANCE.heading) continue;
        // a 端朝向与 b 反向时用 b 的朝向，保证「行进方向」落在下游模块里
        const heading = straight <= reversed ? pa.heading : pb.heading;
        seams.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, gap, heading });
        break;
      }
    }
  }
  return seams;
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
  const pieces = layout.pieces;
  // 当前编辑器画布是五轨；三轨只在数据模型里保留，渲染器仍按五轨宽度绘制
  const halfWidth = (TRACK_WIDTH[5] / 2) * camera.scale * dpr;
  const band = 3 * dpr;
  const reach = 7 * dpr;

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

      // a.x/a.y 是厘米，toScreen 入参换算后也是厘米
      const cx = Math.round((size.width / 2 + (a.x - camera.x) * camera.scale) * dpr);
      const cy = Math.round((size.height / 2 + (a.y - camera.y) * camera.scale) * dpr);
      const rad = (a.heading * Math.PI) / 180;
      const ax = Math.cos(rad);
      const ay = Math.sin(rad);
      const bx = -ay;
      const by = ax;
      const radius = Math.ceil(halfWidth + reach + 4);
      const left = Math.max(0, cx - radius);
      const top = Math.max(0, cy - radius);
      const right = Math.min(ctx.canvas.width, cx + radius + 1);
      const bottom = Math.min(ctx.canvas.height, cy + radius + 1);
      if (right <= left || bottom <= top) break;
      const image = ctx.getImageData(left, top, right - left, bottom - top);
      const luminance = (o: number) => (image.data[o]! * 299 + image.data[o + 1]! * 587 + image.data[o + 2]! * 114) / 1000;
      const pixelAt = (u: number, v: number) => {
        const x = Math.round(cx + u * ax + v * bx);
        const y = Math.round(cy + u * ay + v * by);
        if (x < left || x >= right || y < top || y >= bottom) return -1;
        return ((y - top) * image.width + (x - left)) * 4;
      };

      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const u = dx * ax + dy * ay;
          const v = dx * bx + dy * by;
          if (Math.abs(u) > band || Math.abs(v) > halfWidth - 2) continue;
          const o = ((y - top) * image.width + (x - left)) * 4;
          const lo = pixelAt(-reach, v);
          const ro = pixelAt(reach, v);
          if (lo < 0 || ro < 0) continue;
          const center = luminance(o);
          if (center >= Math.min(luminance(lo), luminance(ro)) - 18) continue;
          for (let c = 0; c < 3; c++) image.data[o + c] = (image.data[lo + c]! + image.data[ro + c]!) / 2;
        }
      }
      ctx.putImageData(image, left, top);
      break;
    }
  }
}

/**
 * 填补「逻辑已连接但端口没重合」留下的白色断口。
 *
 * 江门画法逐模块独立描边，两个端口相距几厘米（仍在 PORT_JOIN_DISTANCE 内、
 * 被判定为已连接）时画布会露出背景色。这里按公共行进方向在两端口之间铺一条
 * 与路面等宽的颜色带：颜色直接取断口两侧的真实像素，沿行进方向线性过渡，
 * 因此高度色/家族色都能延续，且不会引入江门之外的几何或配色。
 */
function bridgeSeamGaps(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
): void {
  const seams = findJoinedSeams(layout).filter((seam) => seam.gap > 0.05);
  if (!seams.length) return;

  // 与 blendJoinedSeams 同一换算：厘米 → CSS 像素 → 设备像素
  const halfWidth = (TRACK_WIDTH[5] / 2) * camera.scale * dpr;
  const pad = 2 * dpr;
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const W = image.width;
  const H = image.height;

  const sample = (x: number, y: number): [number, number, number] | null => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= W || py >= H) return null;
    const o = (py * W + px) * 4;
    if (image.data[o + 3]! < 8) return null;
    return [image.data[o]!, image.data[o + 1]!, image.data[o + 2]!];
  };
  const isBackground = (x: number, y: number): boolean => {
    const c = sample(x, y);
    if (!c) return true;
    // 网格线与背景都是低饱和浅色；路面（高度色/家族色）与之差异明显
    const [r, g, b] = c;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return max > 232 && max - min < 22;
  };

  for (const seam of seams) {
    const cx = (size.width / 2 + (seam.x - camera.x) * camera.scale) * dpr;
    const cy = (size.height / 2 + (seam.y - camera.y) * camera.scale) * dpr;
    const rad = (seam.heading * Math.PI) / 180;
    const ax = Math.cos(rad);
    const ay = Math.sin(rad);
    const bx = -ay;
    const by = ax;

    // 断口沿行进方向的总跨度：3cm 间隙本身 + 两端各一点重叠，避免边缘留白
    const span = seam.gap * camera.scale * dpr + pad * 2;
    const reach = span / 2;
    const radius = Math.ceil(reach + halfWidth + pad * 2);
    const left = Math.max(0, Math.floor(cx - radius));
    const top = Math.max(0, Math.floor(cy - radius));
    const right = Math.min(W, Math.ceil(cx + radius));
    const bottom = Math.min(H, Math.ceil(cy + radius));
    if (right <= left || bottom <= top) continue;

    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const u = dx * ax + dy * ay;
        const v = dx * bx + dy * by;
        if (Math.abs(u) > reach || Math.abs(v) > halfWidth) continue;
        // 只填当前是背景的像素，保护车道线、端盖色与难点标注
        if (!isBackground(x, y)) continue;
        // 取断口两侧真实路面色；某侧取不到时放弃该像素，避免凭空造色
        const from = sample(cx - ax * (reach + pad) + bx * v, cy - ay * (reach + pad) + by * v);
        const to = sample(cx + ax * (reach + pad) + bx * v, cy + ay * (reach + pad) + by * v);
        if (!from || !to) continue;
        const t = Math.max(0, Math.min(1, (u + reach) / span));
        const o = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) image.data[o + c] = from[c]! + (to[c]! - from[c]!) * t;
        image.data[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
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

  const cache = input.planFootprint ? planLayoutCache : layoutCache;
  let klLayout = cache.get(layout);
  if (!klLayout) {
    klLayout = input.planFootprint ? buildTrackLayout(layout, PLAN_CATALOG) : buildTrackLayout(layout);
    cache.set(layout, klLayout);
  }
  const drawCatalog = input.planFootprint ? PLAN_CATALOG : TRACK_CATALOG;

  // 江门四驱联盟原生 2D 坐标系 y 向下（toScreen: y = u + p.y·f）。编辑器世界坐标 y 也按江门四驱联盟方向
  // 解释，因此这里直接用正号映射，保证 2D 与 Canvas（江门四驱联盟 3D 投影）手性一致，
  // 彩虹换道器等非对称零件的贴地车道不会因多翻一次 y 而跑到另一侧。
  const toScreen = (p: { x: number; y: number; z?: number }) => ({
    x: size.width / 2 + (p.x / CM_TO_UNITS - camera.x) * camera.scale,
    y: size.height / 2 + (p.y / CM_TO_UNITS - camera.y) * camera.scale,
  });
  const toWorld = (p: { x: number; y: number }) => ({
    x: ((p.x - size.width / 2) / camera.scale) * CM_TO_UNITS,
    y: ((p.y - size.height / 2) / camera.scale) * CM_TO_UNITS,
  });

  const heightMode = input.colorMode !== "family";
  const draw = () => drawTrack2D(
    ctx,
    size.width,
    size.height,
    heightMode ? withWorldBaseZ(klLayout) : klLayout,
    heightMode ? drawCatalog : familyCatalog(layout),
    {
      transform: { scale: camera.scale / CM_TO_UNITS, toScreen, toWorld },
      zoom: camera.scale,
      viewport: { x: 0, y: 0 },
      showGrid: input.showGrid ?? true,
      showConnections: false,
      showDifficultyLabels: false,
      overlay: false,
      emptyState: false,
      replacementTargetIds: input.selectedUids?.length ? [...input.selectedUids] : [],
      selectedModuleId: input.selectedUid ?? "",
    },
  );

  if (heightMode) withHeightSurfaceColor(draw);
  else draw();

  blendJoinedSeams(ctx, layout, camera, size, dpr);
  bridgeSeamGaps(ctx, layout, camera, size, dpr);
}
