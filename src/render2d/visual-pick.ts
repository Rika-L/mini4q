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
interface PickEntry {
  id: string;
  polygons: Point[][];
  centerline: Point[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const pickCache = new WeakMap<TrackLayout, PickEntry[]>();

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

/** 预换算所有模块的命中几何：pointermove 每次拾取都调用，避免反复分配多边形与中心线。 */
function pickGeometry(layout: TrackLayout): PickEntry[] {
  const cached = pickCache.get(layout);
  if (cached) return cached;
  const solved = planLayout(layout);
  const geometry: PickEntry[] = solved.modules.map((module) => {
    const polygons = hitPolygons(module);
    const centerline = module.centerline.map((point) => ({ x: point.x / CM_TO_UNITS, y: point.y / CM_TO_UNITS }));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const poly of polygons) {
      for (const p of poly) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
    for (const p of centerline) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    if (!Number.isFinite(minX)) {
      minX = maxX = 0;
      minY = maxY = 0;
    }
    return { id: module.id, polygons, centerline, minX, minY, maxX, maxY };
  });
  pickCache.set(layout, geometry);
  return geometry;
}

/** 命中时返回模块 uid（即江门 module.id），否则返回 null */
export function pickVisualPiece(layout: TrackLayout, point: Point, toleranceCm = 4): string | null {
  // 后画的模块优先命中，与内核 pickPiece 的顺序一致
  const geometry = pickGeometry(layout);
  for (let i = geometry.length - 1; i >= 0; i--) {
    const entry = geometry[i]!;
    const slack = toleranceCm > 0 ? toleranceCm : 0;
    if (
      point.x < entry.minX - slack || point.x > entry.maxX + slack ||
      point.y < entry.minY - slack || point.y > entry.maxY + slack
    ) continue;
    for (const polygon of entry.polygons) {
      if (polygon.length > 2 && pointInPolygon(point, polygon)) return entry.id;
    }
    if (toleranceCm > 0 && distanceToPolyline(point, entry.centerline) <= toleranceCm) return entry.id;
  }
  return null;
}
