import type { TrackLayout } from "@/core/geom";
import type { PieceTone } from "@/core/model/types";
import { clampScale, worldToScreen, type Camera, type ScreenSize } from "./camera";
import { DEFAULT_COLOR_MODE } from "./height-color";
import { layoutLabels, type LabelBox, type LabelItem, type Rect } from "./labels";
import { getRenderer, type RendererId } from "@/renderers";
import { getPlanPieceGeometry } from "./jiangmen-2d";

/**
 * 2D 渲染器：赛道本体交给江门四驱联盟绘制器，联系我们自己的相机与交互叠加层。
 *
 * 绘制内核按逐车道足迹绘制模块，坡道、横坡、换道器、彩虹弯等都有
 * 各自的真实形状；我们只叠加难点标注、吸附提示和水印。导出图片复用同一个函数。
 */

/** 网格间距（厘米）：1 格 = 1 米 */
export const GRID_STEP = 100;
const TAU = Math.PI * 2;

export interface DrawOptions {
  /** 是否绘制网格，默认绘制 */
  showGrid?: boolean;
  /** 网格间距（厘米） */
  gridStep?: number;
  /** 当前选中的模块 */
  selectedUid?: string | null;
  /** 多选时的其它选中模块 */
  selectedUids?: readonly string[];
  /** 右下角的水印文字 */
  watermark?: string;
  /** 鼠标悬停的模块（当前画法不支持悬停高亮，保留参数兼容调用方） */
  hoverUid?: string | null;
  /** 正在拖动的模块 */
  draggingUid?: string | null;
  /** 拖动时吸附到的端口，画一个圆环提示（单个，兼容旧调用） */
  snapPoint?: Point | null;
  /** 拖动时吸附到的所有端口：两端同时可吸时画两个实心圆环 */
  snapPoints?: Point[] | null;
  /** 提示范围内但未精确吸附的端口：画空心圆环引导 */
  snapHints?: Point[] | null;
  /** 配色：family 按模块家族，height 按路面高度 */
  colorMode?: "family" | "height";
  /** 渲染器：江门四驱联盟 */
  rendererId?: RendererId;
  /** 平面图鉴用标准足迹替代三维倾斜面的俯视投影；编辑器画布不使用 */
  planFootprint?: boolean;
  /** 是否绘制难点说明：带引线的难点模块名称标签，默认绘制 */
  showLabels?: boolean;
}

export const TONE_FILL: Record<PieceTone, string> = {
  base: "#e2e8f0",
  slope: "#fde68a",
  bank: "#fdba74",
  wave: "#bbf7d0",
  twist: "#bfdbfe",
  changer: "#e9d5ff",
  cliff: "#fecaca",
};

export const TONE_LINE: Record<PieceTone, string> = {
  base: "#94a3b8",
  slope: "#ca8a04",
  bank: "#ea580c",
  wave: "#16a34a",
  twist: "#2563eb",
  changer: "#9333ea",
  cliff: "#dc2626",
};

const COLORS = {
  snap: "#16a34a",
  text: "#0f172a",
  labelBorder: "rgba(51, 65, 85, 0.35)",
};

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/** 缩放低于这个比例时不画难点标注，避免拥挤 */
const LABEL_MIN_SCALE = 0.4;
/** 无吸附时复用的空数组与单元素容器，避免每帧分配。 */
const EMPTY_POINTS: readonly Point[] = [];
const snapSinglePoint: Point[] = [{ x: 0, y: 0 }];
const snapPointScratch: Point = { x: 0, y: 0 };
const HINT_DASH: number[] = [4, 3];
const NO_DASH: number[] = [];
const finitePoint = (point: Point): boolean => Number.isFinite(point.x) && Number.isFinite(point.y);
const finitePoints = (points: readonly Point[] | null | undefined): Point[] | null =>
  Array.isArray(points) ? points.filter((point) => !!point && finitePoint(point)) : null;
const labelObstacleScratch: Rect[] = [];
/** 难点标签项与bounds跨帧复用：layoutLabels 只读入参、返回新盒子，不保留这些对象。 */
const labelItemPool: LabelItem[] = [];
const labelItems: LabelItem[] = [];
const labelTargetScratch: Point[] = [];
const labelOutwardScratch: Point[] = [];
const labelBoundsScratch: Rect = { x: 4, y: 4, w: 0, h: 0 };

type Point = { x: number; y: number };

export function drawTrack(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  options: DrawOptions = {},
): void {
  getRenderer(options.rendererId).draw2D(ctx, layout, camera, size, dpr, {
    selectedUid: options.draggingUid ?? options.selectedUid,
    selectedUids: options.selectedUids,
    showGrid: options.showGrid ?? true,
    gridStep: options.gridStep,
    colorMode: options.colorMode ?? DEFAULT_COLOR_MODE,
    planFootprint: options.planFootprint,
  });

  if (options.showLabels ?? true) drawChallengeLabels(ctx, layout, camera, camera.scale, size);
  // 两端同时吸附时画多个圆环，让用户看清接到了哪些端口
  let snapPoints: readonly Point[] = EMPTY_POINTS;
  const finiteSnapPoints = finitePoints(options.snapPoints);
  if (finiteSnapPoints?.length) snapPoints = finiteSnapPoints;
  if (snapPoints === EMPTY_POINTS && options.snapPoint && finitePoint(options.snapPoint)) {
    snapSinglePoint[0] = options.snapPoint;
    snapPoints = snapSinglePoint;
  }
  for (let snapIndex = 0; snapIndex < snapPoints.length; snapIndex++) {
    const point = snapPoints[snapIndex]!;
    const at = worldToScreen(camera, point, size, snapPointScratch);
    ctx.beginPath();
    ctx.arc(at.x, at.y, 13, 0, TAU);
    ctx.strokeStyle = COLORS.snap;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(at.x, at.y, 4, 0, TAU);
    ctx.fillStyle = COLORS.snap;
    ctx.fill();
  }
  // 提示范围内尚未精确吸附的端口：空心虚线环，告诉用户「这里能接，再靠近一点」
  const hints = finitePoints(options.snapHints) ?? EMPTY_POINTS;
  for (let hintIndex = 0; hintIndex < hints.length; hintIndex++) {
    const point = hints[hintIndex]!;
    let alreadySnapped = false;
    for (let index = 0; index < snapPoints.length; index++) {
      const snapped = snapPoints[index]!;
      if (snapped.x === point.x && snapped.y === point.y) {
        alreadySnapped = true;
        break;
      }
    }
    if (alreadySnapped) continue;
    const at = worldToScreen(camera, point, size, snapPointScratch);
    ctx.beginPath();
    ctx.setLineDash(HINT_DASH);
    ctx.arc(at.x, at.y, 11, 0, TAU);
    ctx.strokeStyle = COLORS.snap;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
  }
  if (options.watermark) {
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = "rgba(100, 116, 139, 0.7)";
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    // 视口尺寸可能来自持久化/外部上报；非有限值会让水印落在 NaN 坐标并被 Canvas 静默丢弃。
    const width = size && Number.isFinite(size.width) ? Math.max(0, size.width) : 0;
    const height = size && Number.isFinite(size.height) ? Math.max(0, size.height) : 0;
    ctx.fillText(options.watermark, width - 12, height - 12);
  }
}

/** 难点说明：每个难点模块旁一个带引线的名称标签，位置由 layoutLabels 计算 */
function drawChallengeLabels(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  scale: number,
  size: ScreenSize,
) {
  // 缩得太小时标签会挤成一团，不画
  if (scale < LABEL_MIN_SCALE) return;
  // 统计包围盒来自导入/估算数据；非有限分量会让中心与外方向变成 NaN/Infinity，
  // layoutLabels 随后丢弃所有标签。取有限分量的中心，缺失时退回相机中心。
  const trackBounds = layout?.stats?.bounds;
  const safeBounds = trackBounds && typeof trackBounds === "object" ? trackBounds : null;
  // 相机中心可能来自异常持久化状态；非有限值不能作为标签外方向的回落中心，
  // 否则 target/outward 全部变成 NaN，layoutLabels 会跳过所有难点标注。
  const safeCameraX = Number.isFinite(camera.x) ? camera.x : 0;
  const safeCameraY = Number.isFinite(camera.y) ? camera.y : 0;
  const finiteCenterX = safeBounds && Number.isFinite(safeBounds.minX) && Number.isFinite(safeBounds.maxX)
    ? (safeBounds.minX + safeBounds.maxX) / 2
    : safeCameraX;
  const finiteCenterY = safeBounds && Number.isFinite(safeBounds.minY) && Number.isFinite(safeBounds.maxY)
    ? (safeBounds.minY + safeBounds.maxY) / 2
    : safeCameraY;
  const halfW = size.width / 2;
  const halfH = size.height / 2;
  const cameraScale = clampScale(camera.scale);
  const cameraX = safeCameraX;
  const cameraY = safeCameraY;
  const items = labelItems;
  items.length = 0;
  const planGeometry = getPlanPieceGeometry(layout);

  // 先收集难点标注；没有难点时跳过整份障碍物包围盒计算。
  for (let index = 0; index < layout.pieces.length; index++) {
    const piece = layout.pieces[index]!;
    if (!piece.def?.challenge) continue;
    const geometry = planGeometry.get(piece.piece.uid);
    if (!geometry) continue;
    const middle = geometry.center;
    const slot = items.length;
    const target = labelTargetScratch[slot] ?? (labelTargetScratch[slot] = { x: 0, y: 0 });
    target.x = halfW + (middle.x - cameraX) * cameraScale;
    target.y = halfH + (middle.y - cameraY) * cameraScale;
    const outward = labelOutwardScratch[slot] ?? (labelOutwardScratch[slot] = { x: 0, y: 0 });
    outward.x = middle.x - finiteCenterX;
    outward.y = middle.y - finiteCenterY;
    const item = labelItemPool[slot] ?? (labelItemPool[slot] = { text: "", target, outward });
    item.text = piece.def?.name ?? "";
    item.target = target;
    item.outward = outward;
    items.push(item);
  }
  if (items.length === 0) return;
  // 相机只有平移与缩放、无旋转：预计算的世界包围盒映射后仍是精确屏幕包围盒。
  const obstacles = labelObstacleScratch;
  obstacles.length = layout.pieces.length;
  for (let index = 0; index < layout.pieces.length; index++) {
    const piece = layout.pieces[index]!;
    const bounds = planGeometry.get(piece.piece.uid)?.bounds ?? piece.bounds;
    const left = halfW + (bounds.minX - cameraX) * cameraScale;
    const top = halfH + (bounds.minY - cameraY) * cameraScale;
    const right = halfW + (bounds.maxX - cameraX) * cameraScale;
    const bottom = halfH + (bounds.maxY - cameraY) * cameraScale;
    const rect = obstacles[index] ?? (obstacles[index] = { x: 0, y: 0, w: 0, h: 0 });
    rect.x = left;
    rect.y = top;
    rect.w = right - left;
    rect.h = bottom - top;
  }
  ctx.font = `12px ${FONT}`;
  labelBoundsScratch.w = size.width - 8;
  labelBoundsScratch.h = size.height - 8;
  const boxes = layoutLabels(items, (text) => ctx.measureText(text).width, obstacles, { bounds: labelBoundsScratch });
  for (let boxIndex = 0; boxIndex < boxes.length; boxIndex++) drawLabelBox(ctx, boxes[boxIndex]!);
}

function drawLabelBox(ctx: CanvasRenderingContext2D, box: LabelBox) {
  const { rect, anchor, target } = box;
  // 引线与末端小圆点
  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  ctx.lineTo(target.x, target.y);
  ctx.strokeStyle = COLORS.labelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(target.x, target.y, 3, 0, TAU);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = COLORS.text;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 标签
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();
  ctx.strokeStyle = COLORS.labelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(box.text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
}
