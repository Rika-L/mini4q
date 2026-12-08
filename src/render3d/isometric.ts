import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, type Face, type MeshColorMode } from "./geometry";

/**
 * 图鉴用的轻量 3D 缩略图。
 *
 * 完整 3D 预览走 React Three Fiber，但列表里同时放几十个 WebGL 画布不现实。
 * 这里复用 `buildTrackFaces` 生成的同一份「面」（路面、矮墙、墙顶线、底座、支柱），
 * 用固定视角的轴测投影按远近排序画到 2D 画布上，缩略图与 3D 预览的建模因此完全一致。
 * 详情页仍使用可 360° 旋转的完整 3D 场景。
 */

type Vec3 = [number, number, number];

/** 默认视角：方位 36°、俯角 30°，与 3D 预览的初始相机一致 */
const YAW = Math.PI / 5;
const PITCH = Math.PI / 6;

const RIGHT: Vec3 = [Math.cos(YAW), 0, -Math.sin(YAW)];
const VIEW: Vec3 = [Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
/** 屏幕向上方向 = 视线方向 × 屏幕右方向 */
const UP: Vec3 = [
  VIEW[1] * RIGHT[2] - VIEW[2] * RIGHT[1],
  VIEW[2] * RIGHT[0] - VIEW[0] * RIGHT[2],
  VIEW[0] * RIGHT[1] - VIEW[1] * RIGHT[0],
];

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

interface Projected {
  x: number;
  y: number;
  depth: number;
}

function project(p: Vec3): Projected {
  return { x: dot(p, RIGHT), y: -dot(p, UP), depth: dot(p, VIEW) };
}

/** 同一深度附近各类面的绘制顺序：底座和底面先画，墙顶线和标线最后画 */
const LAYER_BIAS: Record<Face["type"], number> = {
  pillar: -0.006,
  underside: -0.004,
  base: -0.002,
  road: 0,
  wall: 0.002,
  rail: 0.004,
  paint: 0.006,
};

/** 把一个零件的立体结构画到 2D 画布，返回是否画出了内容 */
export function drawPieceIsometric(
  ctx: CanvasRenderingContext2D,
  layout: TrackLayout,
  width: number,
  height: number,
  dpr: number,
  mode: MeshColorMode = "height",
): boolean {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#101b2b";
  ctx.fillRect(0, 0, width, height);

  const faces = buildTrackFaces(layout, mode).faces;
  if (faces.length === 0) return false;

  const projected = faces.map((face) => face.points.map(project));
  const xs = projected.flat().map((p) => p.x);
  const ys = projected.flat().map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padding = 12;
  const availableW = Math.max(1, width - padding * 2);
  const availableH = Math.max(1, height - padding * 2);
  const boundsW = Math.max(0.001, maxX - minX);
  const boundsH = Math.max(0.001, maxY - minY);
  const scale = Math.min(availableW / boundsW, availableH / boundsH);
  const offsetX = padding + (availableW - boundsW * scale) / 2 - minX * scale;
  const offsetY = padding + (availableH - boundsH * scale) / 2 - minY * scale;

  const order = faces
    .map((face, index) => ({
      index,
      depth: projected[index]!.reduce((sum, p) => sum + p.depth, 0) / 4 + LAYER_BIAS[face.type],
    }))
    .sort((a, b) => a.depth - b.depth);

  for (const { index } of order) {
    const points = projected[index]!.map((p) => ({ x: p.x * scale + offsetX, y: p.y * scale + offsetY }));
    ctx.beginPath();
    ctx.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.x, points[i]!.y);
    ctx.closePath();
    ctx.fillStyle = faces[index]!.color;
    ctx.fill();
  }
  return true;
}
