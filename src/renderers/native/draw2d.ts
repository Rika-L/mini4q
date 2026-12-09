import { getFootprint, type FootprintPoint, type PieceFootprint } from "@/core/catalog/footprints";
import type { PieceLayout, TrackLayout } from "@/core/geom";
import type { PieceTone } from "@/core/model/types";
import { worldToScreen, type Camera, type ScreenSize } from "@/render2d/camera";
import { heightColor } from "@/render2d/height-color";
import type { Render2DOptions } from "../types";

/** 昆仑单位换算：1 cm = 1.2 单位，1 mm = 0.12 单位。这里是自有常量，不依赖昆仑模块。 */
const CM_TO_UNITS = 1.2;
const MM_TO_UNITS = 0.12;

/** 网格间距（厘米）：1 格 = 1 米 */
const GRID_STEP = 100;

const BACKGROUND = "#fbfcfe";
const GRID = "rgba(100, 116, 139, 0.14)";
const GRID_MAJOR = "rgba(100, 116, 139, 0.3)";
const LANE_LINE = "rgba(51, 65, 85, 0.38)";
const SELECTED = "#0f172a";

const TONE_FILL: Record<PieceTone, string> = {
  base: "#e2e8f0",
  slope: "#fde68a",
  bank: "#fdba74",
  wave: "#bbf7d0",
  twist: "#bfdbfe",
  changer: "#e9d5ff",
  cliff: "#fecaca",
};

type Point = { x: number; y: number };

interface Placement {
  piece: PieceLayout;
  footprint: PieceFootprint;
  originX: number;
  originY: number;
  rotation: number;
  mirrored: boolean;
  /** 入口实际海拔高于零件基准的部分，用于全局高度色 */
  worldBaseZ: number;
}

const rotate = (x: number, y: number, deg: number): Point => {
  const rad = (deg * Math.PI) / 180;
  return { x: x * Math.cos(rad) - y * Math.sin(rad), y: x * Math.sin(rad) + y * Math.cos(rad) };
};

/**
 * 用自有足迹数据复刻昆仑的模块摆放：顺序拼接由昆仑端口续接，
 * 转角、镜像、反接与自由摆放仍取编辑器状态。
 */
const placementCache = new WeakMap<TrackLayout, Placement[]>();

function placementsOf(layout: TrackLayout): Placement[] {
  const cached = placementCache.get(layout);
  if (cached) return cached;
  const placements: Placement[] = [];
  let cursor = { x: 0, y: 0, heading: 0, z: 0 };

  for (const piece of layout.pieces) {
    const footprint = piece.def && getFootprint(piece.def.id);
    if (!footprint) continue;
    const mirrored = piece.flip;
    const reversed = !!piece.piece.reverse;
    const turn = piece.piece.turn || 0;
    const free = piece.piece.free;
    const entry = free
      ? { x: free.x, y: free.y, heading: free.heading + turn, z: piece.entry.z }
      : { ...cursor, heading: cursor.heading + turn };

    let rotation = entry.heading;
    let originX = entry.x;
    let originY = entry.y;
    if (reversed) {
      const outletHeading = mirrored ? -footprint.outlet.heading : footprint.outlet.heading;
      rotation = entry.heading + 180 - outletHeading;
      const local = rotate(footprint.outlet.x / CM_TO_UNITS, (mirrored ? -footprint.outlet.y : footprint.outlet.y) / CM_TO_UNITS, rotation);
      originX = entry.x - local.x;
      originY = entry.y - local.y;
    }

    placements.push({
      piece,
      footprint,
      originX,
      originY,
      rotation,
      mirrored,
      worldBaseZ: Math.max(0, entry.z - footprint.originZ),
    });

    const localExit = reversed ? footprint.inlet : footprint.outlet;
    const rotatedExit = rotate(localExit.x / CM_TO_UNITS, (mirrored ? -localExit.y : localExit.y) / CM_TO_UNITS, rotation);
    const exitHeading = reversed
      ? rotation + (mirrored ? -footprint.inlet.heading : footprint.inlet.heading) + 180
      : rotation + (mirrored ? -footprint.outlet.heading : footprint.outlet.heading);
    cursor = {
      x: originX + rotatedExit.x,
      y: originY + rotatedExit.y,
      heading: exitHeading,
      z: footprint.kind === "cliff" ? 0 : entry.z + footprint.delta * (reversed ? -1 : 1),
    };
  }
  placementCache.set(layout, placements);
  return placements;
}

const toWorld = (point: FootprintPoint, placement: Placement): Point => {
  const x = point[0] / CM_TO_UNITS;
  const y = (placement.mirrored ? -point[1] : point[1]) / CM_TO_UNITS;
  const rotated = rotate(x, y, placement.rotation);
  return { x: rotated.x + placement.originX, y: rotated.y + placement.originY };
};

const laneColor = (placement: Placement, colorMode: Render2DOptions["colorMode"], points: FootprintPoint[]): string => {
  if (colorMode === "family") {
    if (placement.piece.def?.id === "start") return "#e2e8f0";
    if (placement.footprint.kind === "cliff") return TONE_FILL.cliff;
    return TONE_FILL[placement.piece.def?.tone ?? "base"] ?? TONE_FILL.base;
  }
  const averageZ = points.reduce((sum, point) => sum + point[2], 0) / points.length;
  const heightMm = averageZ / MM_TO_UNITS + placement.footprint.originZ + placement.worldBaseZ;
  return heightColor(heightMm);
};

function drawGrid(ctx: CanvasRenderingContext2D, camera: Camera, size: ScreenSize): void {
  const left = camera.x - size.width / (2 * camera.scale);
  const right = camera.x + size.width / (2 * camera.scale);
  const top = camera.y - size.height / (2 * camera.scale);
  const bottom = camera.y + size.height / (2 * camera.scale);
  const startX = Math.floor(left / GRID_STEP) * GRID_STEP;
  const startY = Math.floor(top / GRID_STEP) * GRID_STEP;
  ctx.lineWidth = 1;
  for (let x = startX; x <= right; x += GRID_STEP) {
    const at = worldToScreen(camera, { x, y: top }, size);
    ctx.strokeStyle = x % (GRID_STEP * 10) === 0 ? GRID_MAJOR : GRID;
    ctx.beginPath();
    ctx.moveTo(Math.round(at.x) + 0.5, 0);
    ctx.lineTo(Math.round(at.x) + 0.5, size.height);
    ctx.stroke();
  }
  for (let y = startY; y <= bottom; y += GRID_STEP) {
    const at = worldToScreen(camera, { x: left, y }, size);
    ctx.strokeStyle = y % (GRID_STEP * 10) === 0 ? GRID_MAJOR : GRID;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(at.y) + 0.5);
    ctx.lineTo(size.width, Math.round(at.y) + 0.5);
    ctx.stroke();
  }
}

/** 自研 2D 画法：用自有足迹数据画逐车道多边形，完全不调用昆仑引擎 */
export function drawNativeTrack2D(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  camera: Camera,
  size: ScreenSize,
  dpr: number,
  options: Render2DOptions,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, size.width, size.height);
  if (options.showGrid ?? true) drawGrid(ctx, camera, size);

  const toScreen = (point: Point) => worldToScreen(camera, point, size);
  for (const placement of placementsOf(layout)) {
    for (const lane of placement.footprint.lanes) {
      for (let i = 0; i < lane.left.length - 1; i++) {
        const quad = [lane.left[i]!, lane.left[i + 1]!, lane.right[i + 1]!, lane.right[i]!];
        const screen = quad.map((point) => toScreen(toWorld(point, placement)));
        ctx.beginPath();
        ctx.moveTo(screen[0]!.x, screen[0]!.y);
        for (let j = 1; j < screen.length; j++) ctx.lineTo(screen[j]!.x, screen[j]!.y);
        ctx.closePath();
        ctx.fillStyle = laneColor(placement, options.colorMode, quad);
        ctx.fill();
        ctx.strokeStyle = LANE_LINE;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  }

  if (!options.selectedUid) return;
  for (const placement of placementsOf(layout)) {
    if (placement.piece.piece.uid !== options.selectedUid) continue;
    for (const lane of placement.footprint.lanes) {
      const outline = [...lane.left, ...lane.right.slice().reverse()];
      ctx.beginPath();
      outline.forEach((point, index) => {
        const at = toScreen(toWorld(point, placement));
        if (index === 0) ctx.moveTo(at.x, at.y);
        else ctx.lineTo(at.x, at.y);
      });
      ctx.closePath();
      ctx.strokeStyle = SELECTED;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
