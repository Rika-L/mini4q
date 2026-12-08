import type { PieceLayout, Sample, TrackLayout } from "@/core/geom";
import { heightColor } from "@/render2d/height-color";
import { TONE_FILL } from "@/render2d/draw";
import type { MeshColorMode } from "./geometry";
import { HEIGHT_SCALE, RAIL_HEIGHT, ROAD_THICKNESS } from "./geometry";

/**
 * 图鉴用的轻量 3D 缩略图。
 *
 * 完整 3D 预览走 React Three Fiber，但列表里同时放几十个 WebGL 画布 impractical。
 * 这里直接复用几何内核的采样点，用等轴测投影把同一份立体结构画到 2D 画布上：
 * 厚板、落到地面的侧壁、凸起护墙、车道线和坡道防滑纹都在，可快速平铺浏览。
 * 详情页仍使用可 360° 旋转的完整 3D 场景。
 */

type Vec3 = { x: number; y: number; z: number };
type Projected = { x: number; y: number; depth: number };

interface Polygon {
  points: Vec3[];
  fill: string;
  stroke?: string;
  depth: number;
}

/** 与 three.js 场景一致的坐标换算：厘米/毫米 → 米，y 轴向上 */
function pointAt(sample: Sample, ratio: number, halfWidthCm: number, lift: number): Vec3 {
  const lateralCm = (ratio * 2 - 1) * halfWidthCm;
  const zMm = sample.z + lateralCm * 10 * Math.sin((sample.roll * Math.PI) / 180);
  return {
    x: sample.x / 100,
    y: (zMm / 1000) * HEIGHT_SCALE + lift,
    z: -sample.y / 100,
  };
}

function toGround(p: Vec3): Vec3 {
  return { x: p.x, y: -ROAD_THICKNESS, z: p.z };
}

/** 等轴测投影：屏幕 x 向右下、z 向左下，高度 y 向上 */
function project(p: Vec3): Projected {
  return {
    x: (p.x - p.z) * Math.cos(Math.PI / 6),
    y: (p.x + p.z) * 0.5 - p.y,
    depth: p.x + p.z,
  };
}

function darken(hex: string, factor: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.max(0, Math.min(255, Math.round(((value >> shift) & 255) * factor)));
  return `#${[channel(16), channel(8), channel(0)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function surfaceColor(piece: PieceLayout, mode: MeshColorMode, z: number): string {
  return mode === "height" ? heightColor(z) : TONE_FILL[piece.def?.tone ?? "base"];
}

/** 采样点很多时抽稀，缩略图不需要每 5 厘米一段 */
function previewIndices(count: number): number[] {
  const result: number[] = [];
  const step = Math.max(1, Math.ceil((count - 1) / 22));
  for (let i = 0; i < count; i += step) result.push(i);
  if (result[result.length - 1] !== count - 1) result.push(count - 1);
  return result;
}

function buildPolygons(layout: TrackLayout, mode: MeshColorMode): Polygon[] {
  const piece = layout.pieces[0];
  if (!piece?.def) return [];
  const { centerline, left, right } = piece.samples;
  if (centerline.length < 2) return [];

  const polygons: Polygon[] = [];
  const halfWidthCm = layout.trackWidth / 2;
  const indices = previewIndices(centerline.length);
  const push = (points: Vec3[], fill: string, stroke?: string) => {
    const projected = points.map(project);
    polygons.push({
      points,
      fill,
      stroke,
      depth: projected.reduce((sum, p) => sum + p.depth, 0) / projected.length,
    });
  };

  for (let n = 0; n < indices.length - 1; n++) {
    const i = indices[n]!;
    const j = indices[n + 1]!;
    const li = left[i]!;
    const lj = left[j]!;
    const ri = right[i]!;
    const rj = right[j]!;
    const z = (centerline[i]!.z + centerline[j]!.z) / 2;
    const base = surfaceColor(piece, mode, z);

    const lTopI = pointAt(li, 1, halfWidthCm, 0);
    const lTopJ = pointAt(lj, 1, halfWidthCm, 0);
    const rTopI = pointAt(ri, 0, halfWidthCm, 0);
    const rTopJ = pointAt(rj, 0, halfWidthCm, 0);
    const lGroundI = toGround(lTopI);
    const lGroundJ = toGround(lTopJ);
    const rGroundI = toGround(rTopI);
    const rGroundJ = toGround(rTopJ);

    // 从路面一直落到地面的侧壁：高处模块露出更多侧面，坡道成为实心楔形
    push([lTopI, lGroundI, lGroundJ, lTopJ], darken(base, 0.7));
    push([rTopI, rGroundI, rGroundJ, rTopJ], darken(base, 0.62));
    if (n === 0) push([lTopI, rTopI, rGroundI, lGroundI], darken(base, 0.55));
    if (n === indices.length - 2) push([lTopJ, rTopJ, rGroundJ, lGroundJ], darken(base, 0.55));

    // 路面与车道分隔线
    push([lTopI, rTopI, rTopJ, lTopJ], base, "rgba(51, 65, 85, 0.2)");
    for (let lane = 1; lane < 5; lane++) {
      const ratio = lane / 5;
      const half = 0.006;
      push(
        [
          pointAt(li, ratio - half, halfWidthCm, 0.0025),
          pointAt(li, ratio + half, halfWidthCm, 0.0025),
          pointAt(lj, ratio + half, halfWidthCm, 0.0025),
          pointAt(lj, ratio - half, halfWidthCm, 0.0025),
        ],
        "#94a3b8",
      );
    }

    // 两侧凸起护墙：外侧立面 + 顶面
    for (const side of [0, 1] as const) {
      const inner = side === 1 ? 0.94 : 0.06;
      const outer = side === 1 ? 1 : 0;
      const ai = side === 1 ? li : ri;
      const aj = side === 1 ? lj : rj;
      push(
        [
          pointAt(ai, inner, halfWidthCm, 0),
          pointAt(ai, inner, halfWidthCm, RAIL_HEIGHT),
          pointAt(aj, inner, halfWidthCm, RAIL_HEIGHT),
          pointAt(aj, inner, halfWidthCm, 0),
        ],
        "#d7e0ea",
      );
      push(
        [
          pointAt(ai, inner, halfWidthCm, RAIL_HEIGHT),
          pointAt(ai, outer, halfWidthCm, RAIL_HEIGHT),
          pointAt(aj, outer, halfWidthCm, RAIL_HEIGHT),
          pointAt(aj, inner, halfWidthCm, RAIL_HEIGHT),
        ],
        "#ffffff",
      );
    }

    // 起伏类模块的横向防滑纹，以及起点模块的起跑线
    const kind = piece.def.height.kind;
    if ((kind === "slope" || kind === "hump" || kind === "wave" || kind === "profile") && n % 2 === 0) {
      push(
        [
          pointAt(li, 0.08, halfWidthCm, 0.004),
          pointAt(li, 0.92, halfWidthCm, 0.004),
          pointAt(lj, 0.92, halfWidthCm, 0.004),
          pointAt(lj, 0.08, halfWidthCm, 0.004),
        ],
        "#fffdf5",
      );
    }
    if (piece.def.id === "start" && n === 0) {
      push(
        [
          pointAt(li, 0, halfWidthCm, 0.006),
          pointAt(li, 1, halfWidthCm, 0.006),
          pointAt(lj, 1, halfWidthCm, 0.006),
          pointAt(lj, 0, halfWidthCm, 0.006),
        ],
        "#1e293b",
      );
    }
  }

  // x + z 越大越靠近观察者，后画的覆盖先画的
  return polygons.sort((a, b) => a.depth - b.depth);
}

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
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, width, height);

  const polygons = buildPolygons(layout, mode);
  if (polygons.length === 0) return false;

  const projected = polygons.map((polygon) => polygon.points.map(project));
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

  polygons.forEach((polygon, index) => {
    const points = projected[index]!.map((p) => ({ x: p.x * scale + offsetX, y: p.y * scale + offsetY }));
    if (points.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.x, points[i]!.y);
    ctx.closePath();
    ctx.fillStyle = polygon.fill;
    ctx.fill();
    if (polygon.stroke) {
      ctx.strokeStyle = polygon.stroke;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  });
  return true;
}
