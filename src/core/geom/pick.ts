import { pointInPolygon, withinPolylineDistance } from "./polygon";
import type { PieceLayout, TrackLayout } from "./layout";
import type { Point } from "./sample";

/**
 * 拾取：找出画布上某个世界坐标点落在哪个模块上。
 * 后画的模块排在前面，重叠时优先返回序列中靠后的模块。
 */

export interface PickOptions {
  /** 容差（厘米）：点落在赛道边缘外这段距离内仍然算命中，方便手指点击 */
  tolerance?: number;
}

const DEFAULT_TOLERANCE = 4;
const DEFAULT_TRACK_WIDTH = 59;

export function pickPiece(layout: TrackLayout, point: Point, options: PickOptions = {}): PieceLayout | null {
  // 拾取坐标来自指针事件或未净化的外部数据；缺失点对象时读 .x 会抛 TypeError。
  // 与框选、拖放落件等入口一致，非法坐标按「未命中」处理。
  if (!point || typeof point !== "object") return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const safeOptions = options && typeof options === "object" ? options : {};
  const requested = safeOptions.tolerance ?? DEFAULT_TOLERANCE;
  const tolerance = Number.isFinite(requested) && requested >= 0 ? requested : 0;
  // 布局可能来自外部缓存/持久化；轨道宽度非法时按五轨默认宽度处理，避免容差变成 NaN 后漏掉命中。
  const trackWidth = Number.isFinite(layout.trackWidth) && layout.trackWidth >= 0 ? layout.trackWidth : DEFAULT_TRACK_WIDTH;
  const half = trackWidth / 2;
  const slack = half + tolerance;
  const pieces = layout.pieces;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    // 导入/外部缓存的布局可能带损坏的采样容器；缺失轮廓时跳过，不参与拾取。
    const outline = piece?.samples?.outline;
    if (!piece?.def || !Array.isArray(outline) || outline.length === 0) continue;
    // 轮廓包围盒外扩容差后仍不包含该点，就不可能落在轮廓或中心线容差内，
    // 先用包围盒排除远处模块，避免逐块跑多边形与折线判定。
    const bounds = piece.bounds;
    // 外部缓存/导入的布局可能带损坏的包围盒；此时无法用它排除远处模块，
    // 但轮廓与中心线仍可用，跳过包围盒直接做精确判定，不让读取 minX 抛错。
    const boundsValid = Boolean(bounds) && typeof bounds === "object"
      && Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX)
      && Number.isFinite(bounds.minY) && Number.isFinite(bounds.maxY);
    if (boundsValid && (
      point.x < bounds.minX - slack || point.x > bounds.maxX + slack ||
      point.y < bounds.minY - slack || point.y > bounds.maxY + slack
    )) continue;
    if (pointInPolygon(point, outline)) return piece;
    if (tolerance > 0 && Array.isArray(piece.samples.centerline)
      && withinPolylineDistance(point, piece.samples.centerline, slack)) return piece;
  }
  return null;
}
