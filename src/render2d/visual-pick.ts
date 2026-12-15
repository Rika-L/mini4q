import type { Point, TrackLayout } from "@/core/geom";
import { pointInPolygon, withinPolylineDistance } from "@/core/geom/polygon";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import type { KLLayout, KLPoint } from "@/jiangmen/types";
import { getPlanLayout } from "./jiangmen-2d";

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
  return getPlanLayout(layout);
}

/** 每条车道由相邻两条边界围成；逐条测试才能覆盖换道器这种车道不共边的外形 */
function hitPolygons(module: { boundaries: KLPoint[][] }): Point[][] {
  const edges = module.boundaries;
  // 求解结果可能来自损坏/旧版数据；边界容器不是数组时按无轮廓处理，
  // 否则 edges.length / reduce 会让每次 hover 命中检测抛错。
  if (!Array.isArray(edges) || edges.length < 2) return [];
  // 求解结果里的单个非有限顶点会让 pointInPolygon 拒绝整条多边形，使可见模块点不到；
  // 这里先按有限坐标过滤，丢掉坏点后用剩余顶点保持可命中的轮廓。
  const toCm = (points: KLPoint[]): Point[] => (Array.isArray(points) ? points : []).reduce<Point[]>((result, point) => {
    if (!point || typeof point !== "object" || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return result;
    result.push({ x: point.x / CM_TO_UNITS, y: point.y / CM_TO_UNITS });
    return result;
  }, []);
  const polygons: Point[][] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    // 前一条边界正序 + 后一条边界逆序：一次分配、倒填逆序段，省去 map/reverse/spread 中间数组。
    const left = toCm(edges[i]!);
    const right = toCm(edges[i + 1]!);
    if (left.length + right.length < 3) continue;
    const polygon: Point[] = new Array(left.length + right.length);
    for (let index = 0; index < left.length; index++) polygon[index] = left[index]!;
    for (let index = 0; index < right.length; index++) polygon[left.length + index] = right[right.length - 1 - index]!;
    polygons.push(polygon);
  }
  return polygons;
}

/** 预换算所有模块的命中几何：pointermove 每次拾取都调用，避免反复分配多边形与中心线。 */
function pickGeometry(layout: TrackLayout): PickEntry[] {
  const cached = pickCache.get(layout);
  if (cached) return cached;
  const solved = planLayout(layout);
  const modules = solved.modules;
  const geometry: PickEntry[] = new Array(modules.length);
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const includePoint = (p: Point): void => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.minY = Math.min(bounds.minY, p.y);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.maxY = Math.max(bounds.maxY, p.y);
  };
  for (let moduleIndex = 0; moduleIndex < modules.length; moduleIndex++) {
    const module = modules[moduleIndex]!;
    const polygons = hitPolygons(module);
    const sourceCenterline = module.centerline;
    // 中心线容器可能是 null/非数组；按空线处理，避免拾取时读取 length/索引抛错。
    const validCenterline = Array.isArray(sourceCenterline) ? sourceCenterline : [];
    const centerline: Point[] = [];
    for (let index = 0; index < validCenterline.length; index++) {
      const point = validCenterline[index]!;
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      centerline.push({ x: point.x / CM_TO_UNITS, y: point.y / CM_TO_UNITS });
    }
    bounds.minX = Infinity;
    bounds.minY = Infinity;
    bounds.maxX = -Infinity;
    bounds.maxY = -Infinity;
    for (let polyIndex = 0; polyIndex < polygons.length; polyIndex++) {
      const poly = polygons[polyIndex]!;
      for (let pointIndex = 0; pointIndex < poly.length; pointIndex++) {
        includePoint(poly[pointIndex]!);
      }
    }
    for (let pointIndex = 0; pointIndex < centerline.length; pointIndex++) {
      includePoint(centerline[pointIndex]!);
    }
    if (!Number.isFinite(bounds.minX)) {
      bounds.minX = bounds.maxX = 0;
      bounds.minY = bounds.maxY = 0;
    }
    geometry[moduleIndex] = { id: module.id, polygons, centerline, ...bounds };
  }
  pickCache.set(layout, geometry);
  return geometry;
}

/** 命中时返回模块 uid（即江门 module.id），否则返回 null */
export function pickVisualPiece(layout: TrackLayout, point: Point, toleranceCm = 4): string | null {
  // 指针事件可能来自损坏的交互状态；空点或非对象读 .x 会抛 TypeError 中断 hover。
  if (!point || typeof point !== "object"
    || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  // 后画的模块优先命中，与内核 pickPiece 的顺序一致
  const geometry = pickGeometry(layout);
  // 非有限容差必须归零：NaN 会让包围盒不等式全部为 false，退化成「任何点都命中第一个模块」。
  const slack = Number.isFinite(toleranceCm) && toleranceCm > 0 ? toleranceCm : 0;
  for (let i = geometry.length - 1; i >= 0; i--) {
    const entry = geometry[i]!;
    if (
      point.x < entry.minX - slack || point.x > entry.maxX + slack ||
      point.y < entry.minY - slack || point.y > entry.maxY + slack
    ) continue;
    for (let polygonIndex = 0; polygonIndex < entry.polygons.length; polygonIndex++) {
      const polygon = entry.polygons[polygonIndex]!;
      if (polygon.length > 2 && pointInPolygon(point, polygon)) return entry.id;
    }
    if (slack > 0 && withinPolylineDistance(point, entry.centerline, slack)) return entry.id;
  }
  return null;
}
