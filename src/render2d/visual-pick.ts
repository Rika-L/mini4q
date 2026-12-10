import type { Point, TrackLayout } from "@/core/geom";
import { distanceToPolyline, pointInPolygon } from "@/core/geom/polygon";
import { buildTrackLayout, CM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import type { KLLayout, KLPoint } from "@/jiangmen/types";

/**
 * 与 2D 画布绘制完全一致的命中检测。
 *
 * `core/geom/pick.ts` 用的是几何内核的模块轮廓，但编辑器 2D 画布通过江门
 * 渲染内核绘制昆仑数据库的「标准平面足迹」。两者的端口与包络并不总是一致：
 * 彩虹换道器内核轮廓只到 x=90cm，而画布上的拱形到 x=150cm，导致拱的右半边
 * 鼠标明明在上面却点不到。这里用同一份 PLAN_CATALOG 求解结果做命中检测，
 * 保证「看得见就点得到」。
 *
 * 江门内部单位 1cm = 1.2 单位；输入与输出都使用世界坐标（厘米）。
 */

const cache = new WeakMap<TrackLayout, KLLayout>();

function planLayout(layout: TrackLayout): KLLayout {
  const cached = cache.get(layout);
  if (cached) return cached;
  const solved = buildTrackLayout(layout, PLAN_CATALOG);
  cache.set(layout, solved);
  return solved;
}

/** 每条车道由相邻两条边界围成；逐条测试才能覆盖换道器这种车道不共边的外形 */
function hitPolygons(module: { boundaries: KLPoint[][] }): Point[][] {
  const edges = module.boundaries;
  if (edges.length < 2) return [];
  const toCm = (p: KLPoint): Point => ({ x: p.x / CM_TO_UNITS, y: p.y / CM_TO_UNITS });
  const polygons: Point[][] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    polygons.push([...edges[i]!.map(toCm), ...[...edges[i + 1]!].reverse().map(toCm)]);
  }
  return polygons;
}

/** 命中时返回模块 uid（即江门 module.id），否则返回 null */
export function pickVisualPiece(layout: TrackLayout, point: Point, toleranceCm = 4): string | null {
  const solved = planLayout(layout);
  // 后画的模块优先命中，与内核 pickPiece 的顺序一致
  for (let i = solved.modules.length - 1; i >= 0; i--) {
    const solvedModule = solved.modules[i]!;
    if (hitPolygons(solvedModule).some((polygon) => polygon.length > 2 && pointInPolygon(point, polygon))) return solvedModule.id;
    const centerline = solvedModule.centerline.map((p) => ({ x: p.x / CM_TO_UNITS, y: p.y / CM_TO_UNITS }));
    if (toleranceCm > 0 && distanceToPolyline(point, centerline) <= toleranceCm) return solvedModule.id;
  }
  return null;
}
