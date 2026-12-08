import { CLOSE_TOLERANCE, type PieceLayout, type TrackLayout } from "@/core/geom";
import type { HeightSpec, PieceTone, RollSpec } from "@/core/model/types";
import { worldToScreen, type Camera, type ScreenSize } from "./camera";
import { heightColor } from "./height-color";
import { layoutLabels, type LabelBox, type Rect } from "./labels";

/**
 * 2D 渲染器：把几何内核的采样结果画到 Canvas 2D 上。
 *
 * 全部在屏幕坐标系里绘制（先把世界坐标转成屏幕坐标），这样线宽、虚线和文字
 * 不会随缩放变形。导出图片时用同一个函数换一张离屏画布重绘即可。
 */

/** 网格间距（厘米）：1 格 = 1 米 */
export const GRID_STEP = 100;

export interface DrawOptions {
  /** 是否绘制网格，默认绘制 */
  showGrid?: boolean;
  /** 当前选中的模块 */
  selectedUid?: string | null;
  /** 右下角的水印文字 */
  watermark?: string;
  /** 鼠标悬停的模块 */
  hoverUid?: string | null;
  /** 正在拖动的模块 */
  draggingUid?: string | null;
  /** 拖动时吸附到的端口，画一个圆环提示 */
  snapPoint?: Point | null;
  /** 配色：family 按模块家族（默认），height 按路面高度。图例由界面另行绘制 */
  colorMode?: "family" | "height";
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
  background: "#fbfcfe",
  grid: "rgba(100, 116, 139, 0.14)",
  gridMajor: "rgba(100, 116, 139, 0.3)",
  laneLine: "rgba(51, 65, 85, 0.38)",
  arrow: "rgba(51, 65, 85, 0.5)",
  selected: "#0f172a",
  start: "#0f172a",
  open: "#dc2626",
  turn: "#7c3aed",
  gap: "#f59e0b",
  entry: "#16a34a",
  exit: "#2563eb",
  snap: "#16a34a",
  heightLine: "#64748b",
  text: "#0f172a",
  labelBg: "rgba(255, 255, 255, 0.88)",
  labelBorder: "rgba(51, 65, 85, 0.35)",
};

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/** 缩放低于这个比例时不画文字标注，避免拥挤 */
const LABEL_MIN_SCALE = 0.7;

type Point = { x: number; y: number };

export function drawTrack(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  options: DrawOptions = {},
): void {
  const showGrid = options.showGrid ?? true;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, size.width, size.height);

  const toScreen = (p: Point) => worldToScreen(camera, p, size);

  if (showGrid) drawGrid(ctx, camera, size);
  // 接缝线画在模块下面，穿过模块的部分会被底板盖住，只露出断开处的空隙；
  // 闭合赛道内部仍可能有被拖开的模块，所以不能只看是否闭合
  drawJoints(ctx, layout, toScreen);
  for (const piece of layout.pieces) {
    const uid = piece.piece.uid;
    const state: PieceState =
      !piece.def
        ? "normal"
        : uid === options.draggingUid || uid === options.selectedUid
          ? "selected"
          : uid === options.hoverUid
            ? "hover"
            : "normal";
    drawPiece(ctx, layout, piece, toScreen, camera.scale, state, options.colorMode ?? "family");
  }
  drawStart(ctx, layout, toScreen);
  // 顺旋、逆旋产生的转角标记画在赛道之上
  for (const piece of layout.pieces) {
    if (piece.piece.turn !== 0) drawTurnMark(ctx, piece, toScreen);
  }
  if (!layout.closure.closed && layout.pieces.length > 1) {
    drawOpenEnd(ctx, layout, toScreen);
  }
  if (options.showLabels ?? true) drawChallengeLabels(ctx, layout, toScreen, camera.scale, size);
  if (options.snapPoint) {
    const at = toScreen(options.snapPoint);
    ctx.beginPath();
    ctx.arc(at.x, at.y, 13, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.snap;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(at.x, at.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.snap;
    ctx.fill();
  }
  if (options.watermark) {
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = "rgba(100, 116, 139, 0.7)";
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(options.watermark, size.width - 12, size.height - 12);
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, camera: Camera, size: ScreenSize) {
  const halfW = size.width / 2 / camera.scale;
  const halfH = size.height / 2 / camera.scale;
  const minX = camera.x - halfW;
  const maxX = camera.x + halfW;
  const minY = camera.y - halfH;
  const maxY = camera.y + halfH;
  const tooDense = (maxX - minX) / GRID_STEP > 160;

  const line = (from: Point, to: Point, color: string) => {
    const a = worldToScreen(camera, from, size);
    const b = worldToScreen(camera, to, size);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  for (let x = Math.floor(minX / GRID_STEP) * GRID_STEP; x <= maxX; x += GRID_STEP) {
    if (tooDense && x % (GRID_STEP * 5) !== 0) continue;
    const major = x % (GRID_STEP * 5) === 0;
    line({ x, y: minY }, { x, y: maxY }, major ? COLORS.gridMajor : COLORS.grid);
  }
  for (let y = Math.floor(minY / GRID_STEP) * GRID_STEP; y <= maxY; y += GRID_STEP) {
    if (tooDense && y % (GRID_STEP * 5) !== 0) continue;
    const major = y % (GRID_STEP * 5) === 0;
    line({ x: minX, y }, { x: maxX, y }, major ? COLORS.gridMajor : COLORS.grid);
  }
}

/** 模块的显示状态：普通、悬停、选中或拖动 */
type PieceState = "normal" | "hover" | "selected";

function drawPiece(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  piece: PieceLayout,
  toScreen: (p: Point) => Point,
  scale: number,
  state: PieceState,
  colorMode: "family" | "height",
) {
  const tone = piece.def?.tone ?? "base";
  const outline = piece.samples.outline.map(toScreen);

  // 底板
  tracePolygon(ctx, outline);
  ctx.fillStyle = colorMode === "height" ? heightFill(ctx, piece, toScreen) : TONE_FILL[tone];
  ctx.fill();
  if (state !== "normal") {
    // 选中或悬停时铺一层半透明的高亮色
    ctx.fillStyle = state === "selected" ? "rgba(15, 23, 42, 0.1)" : "rgba(15, 23, 42, 0.05)";
    ctx.fill();
  }
  const emphasis = state === "selected";
  if (emphasis) {
    // 外圈发光，缩得很小时也能看出选中的是哪一个
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.55)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = COLORS.selected;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  // 按高度着色时轮廓用中性灰，避免家族色和高度色混在一起
  ctx.strokeStyle = state === "normal" ? (colorMode === "height" ? COLORS.heightLine : TONE_LINE[tone]) : COLORS.selected;
  ctx.lineWidth = emphasis ? 3 : state === "hover" ? 2.5 : 1.5;
  ctx.stroke();
  if (emphasis) {
    drawPort(ctx, toScreen(piece.entry), COLORS.entry, "入口", scale);
    drawPort(ctx, toScreen(piece.exit), COLORS.exit, "出口", scale);
  }

  const lanes = layout.trackWidth === 60 ? 5 : 3;
  const laneWidth = layout.trackWidth / lanes;

  // 车道分隔线
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = COLORS.laneLine;
  ctx.lineWidth = 1;
  for (let k = 1; k < lanes; k++) {
    const offset = -layout.trackWidth / 2 + laneWidth * k;
    traceLine(ctx, lanePoints(piece, offset).map(toScreen));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 行进方向的箭头
  // 沿中心线每隔 80 厘米画一个
  ctx.strokeStyle = COLORS.arrow;
  ctx.lineWidth = 1.5;
  const spacing = 80;
  let travelled = spacing / 2;
  let previous = piece.samples.centerline[0];
  for (const s of piece.samples.centerline) {
    travelled += Math.hypot(s.x - previous.x, s.y - previous.y);
    previous = s;
    if (travelled < spacing) continue;
    travelled = 0;
    drawChevron(ctx, toScreen(s), s.heading, Math.min(9, Math.max(5, scale * 5)));
  }

  // 高度与横坡标注
  const label = describePiece(piece);
  if (label && scale >= LABEL_MIN_SCALE) {
    const middle = piece.samples.centerline[Math.floor(piece.samples.centerline.length / 2)];
    if (middle) drawLabel(ctx, toScreen(middle), label);
  }
}

/**
 * 按高度着色：坡道这类高度连续变化的模块，从入口到出口做颜色过渡；
 * 起伏类模块中段更高，所以中间取模块中点的颜色。
 */
function heightFill(ctx: CanvasRenderingContext2D, piece: PieceLayout, toScreen: (p: Point) => Point): string | CanvasGradient {
  const samples = piece.samples.centerline;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const middle = samples[Math.floor(samples.length / 2)];
  if (!first || !last || !middle) return heightColor(piece.entry.z);
  const a = toScreen(first);
  const b = toScreen(last);
  // 入口和出口在屏幕上重合时无法做线性过渡，取三段中最高的颜色
  if (Math.hypot(a.x - b.x, a.y - b.y) < 2) {
    return heightColor(Math.max(first.z, middle.z, last.z));
  }
  const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  gradient.addColorStop(0, heightColor(first.z));
  gradient.addColorStop(0.5, heightColor(middle.z));
  gradient.addColorStop(1, heightColor(last.z));
  return gradient;
}

/** 选中的模块用圆点标出入口和出口 */
function drawPort(ctx: CanvasRenderingContext2D, at: Point, color: string, text: string, scale: number) {
  ctx.beginPath();
  ctx.arc(at.x, at.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (scale < LABEL_MIN_SCALE) return;
  ctx.font = `bold 11px ${FONT}`;
  const width = ctx.measureText(text).width;
  ctx.fillStyle = COLORS.labelBg;
  ctx.strokeStyle = COLORS.labelBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(at.x + 8, at.y - 9, width + 8, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, at.x + 12 + width / 2, at.y + 0.5);
}

/** 自由摆放后没有接上的接缝：用橙色虚线把前一个出口和这个入口连起来 */
function drawJoints(ctx: CanvasRenderingContext2D, layout: TrackLayout, toScreen: (p: Point) => Point) {
  const pieces = layout.pieces;
  for (let i = 1; i < pieces.length; i++) {
    const piece = pieces[i];
    if (!piece.def || piece.joint.gap <= CLOSE_TOLERANCE.position) continue;
    const from = toScreen(pieces[i - 1].exit);
    const to = toScreen(piece.entry);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = COLORS.gap;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `11px ${FONT}`;
    const text = `未连接 ${piece.joint.gap.toFixed(0)} cm`;
    const width = ctx.measureText(text).width;
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    ctx.fillStyle = COLORS.labelBg;
    ctx.strokeStyle = COLORS.gap;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mid.x - width / 2 - 4, mid.y - 9, width + 8, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b45309";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, mid.x, mid.y + 0.5);
  }
}

/** 沿中心线按固定横向偏移取出的点（车道线） */
function lanePoints(piece: PieceLayout, offset: number): Point[] {
  return piece.samples.centerline.map((s) => {
    const a = ((s.heading + 90) * Math.PI) / 180;
    return { x: s.x + offset * Math.cos(a), y: s.y + offset * Math.sin(a) };
  });
}

function tracePolygon(ctx: CanvasRenderingContext2D, points: Point[]) {
  traceLine(ctx, points);
  ctx.closePath();
}

/** 连成一串折线，不闭合首尾 */
function traceLine(ctx: CanvasRenderingContext2D, points: Point[]) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}

/** 行进方向的小箭头（屏幕坐标的 y 轴向下，所以角度取反） */
function drawChevron(ctx: CanvasRenderingContext2D, at: Point, heading: number, size: number) {
  const a = (-heading * Math.PI) / 180;
  const spread = Math.PI / 5;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  ctx.beginPath();
  ctx.moveTo(at.x - dx * size - Math.cos(a + spread) * size * 0.7, at.y - dy * size - Math.sin(a + spread) * size * 0.7);
  ctx.lineTo(at.x, at.y);
  ctx.lineTo(at.x - dx * size - Math.cos(a - spread) * size * 0.7, at.y - dy * size - Math.sin(a - spread) * size * 0.7);
  ctx.stroke();
}

function describePiece(piece: PieceLayout): string | null {
  const def = piece.def;
  if (!def) return null;
  const parts: string[] = [];
  const height = describeHeight(def.height);
  if (height) parts.push(height);
  const roll = describeRoll(def.roll);
  if (roll) parts.push(roll);
  return parts.length ? parts.join(" · ") : null;
}

function describeHeight(height: HeightSpec): string | null {
  switch (height.kind) {
    case "flat":
    case "profile":
      return null;
    case "slope":
      return height.rise > 0 ? `上坡 ${height.rise}` : `下坡 ${-height.rise}`;
    case "hump":
      return height.peaks > 1 ? `双峰 ${height.height}` : `山峰 ${height.height}`;
    case "wave":
      return `波浪 ±${height.amplitude}`;
    case "drop":
      return height.height > 0 ? `落差 ${height.height}` : "落到地面";
  }
}

function describeRoll(roll: RollSpec | undefined): string | null {
  if (roll === undefined) return null;
  if (typeof roll === "number") return `${roll}° 横坡`;
  return `横坡 ${roll.from}→${roll.to}°`;
}

function drawLabel(ctx: CanvasRenderingContext2D, at: Point, text: string) {
  ctx.font = `12px ${FONT}`;
  const width = ctx.measureText(text).width;
  const padX = 5;
  const height = 18;
  const left = at.x - width / 2 - padX;
  const top = at.y - height / 2;
  ctx.fillStyle = COLORS.labelBg;
  ctx.strokeStyle = COLORS.labelBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(left, top, width + padX * 2, height, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, at.x, at.y + 0.5);
}

function drawStart(ctx: CanvasRenderingContext2D, layout: TrackLayout, toScreen: (p: Point) => Point) {
  const first = layout.pieces[0];
  if (!first) return;
  const entry = first.entry;
  const half = layout.trackWidth / 2;
  const a = ((entry.heading + 90) * Math.PI) / 180;
  const p1 = toScreen({ x: entry.x + half * Math.cos(a), y: entry.y + half * Math.sin(a) });
  const p2 = toScreen({ x: entry.x - half * Math.cos(a), y: entry.y - half * Math.sin(a) });
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.strokeStyle = COLORS.start;
  ctx.lineWidth = 4;
  ctx.stroke();

  const label = toScreen(entry);
  const b = (-entry.heading * Math.PI) / 180;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = label.x - Math.cos(b) * 40;
  const y = label.y - Math.sin(b) * 40;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.strokeText("START", x, y);
  ctx.fillStyle = COLORS.start;
  ctx.fillText("START", x, y);
}

/**
 * 转角标记：在模块入口处画一小段圆弧和角度，表示顺旋或逆旋在这里转了多少。
 * 圆弧从上一段的朝向扫到本段的朝向；屏幕坐标 y 轴向下，所以角度取反。
 */
function drawTurnMark(ctx: CanvasRenderingContext2D, piece: PieceLayout, toScreen: (p: Point) => Point) {
  const turn = piece.piece.turn;
  if (!piece.def || Math.abs(turn) < 0.5) return;
  const at = toScreen(piece.entry);
  const radius = 16;
  const from = (-piece.entry.heading * Math.PI) / 180;
  const to = (-(piece.entry.heading - turn) * Math.PI) / 180;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, Math.min(from, to), Math.max(from, to));
  ctx.strokeStyle = COLORS.turn;
  ctx.lineWidth = 2;
  ctx.stroke();

  const text = `${turn > 0 ? "逆旋" : "顺旋"} ${Math.abs(turn)}°`;
  ctx.font = `11px ${FONT}`;
  const width = ctx.measureText(text).width;
  const middle = (from + to) / 2;
  const labelAt = { x: at.x + Math.cos(middle) * (radius + 14), y: at.y + Math.sin(middle) * (radius + 14) };
  ctx.fillStyle = COLORS.labelBg;
  ctx.strokeStyle = COLORS.labelBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(labelAt.x - width / 2 - 4, labelAt.y - 9, width + 8, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.turn;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, labelAt.x, labelAt.y + 0.5);
}

/** 难点说明：每个难点模块旁一个带引线的名称标签，位置由 layoutLabels 计算 */
function drawChallengeLabels(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  toScreen: (p: Point) => Point,
  scale: number,
  size: ScreenSize,
) {
  // 缩得太小时标签会挤成一团，不画
  if (scale < 0.4) return;
  const center = { x: (layout.stats.bounds.minX + layout.stats.bounds.maxX) / 2, y: (layout.stats.bounds.minY + layout.stats.bounds.maxY) / 2 };
  const items = layout.pieces
    .filter((piece) => piece.def?.challenge)
    .map((piece) => {
      const middle = piece.samples.centerline[Math.floor(piece.samples.centerline.length / 2)];
      return { text: piece.def?.name ?? "", target: toScreen(middle), outward: { x: middle.x - center.x, y: middle.y - center.y } };
    });
  if (items.length === 0) return;

  const obstacles: Rect[] = layout.pieces.map((piece) => {
    const xs = piece.samples.outline.map((p) => toScreen(p).x);
    const ys = piece.samples.outline.map((p) => toScreen(p).y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
  });
  ctx.font = `12px ${FONT}`;
  const boxes = layoutLabels(items, (text) => ctx.measureText(text).width, obstacles, {
    bounds: { x: 4, y: 4, w: size.width - 8, h: size.height - 8 },
  });
  for (const box of boxes) drawLabelBox(ctx, box);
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
  ctx.arc(target.x, target.y, 3, 0, Math.PI * 2);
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

/** 未闭合时，用红色虚线把末端和起点连起来，提示还差多少 */
function drawOpenEnd(ctx: CanvasRenderingContext2D, layout: TrackLayout, toScreen: (p: Point) => Point) {
  const last = layout.pieces[layout.pieces.length - 1];
  const first = layout.pieces[0];
  if (!last || !first) return;
  const from = toScreen(last.exit);
  const to = toScreen(first.entry);
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = COLORS.open;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(from.x, from.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = COLORS.open;
  ctx.lineWidth = 2;
  ctx.stroke();
}
