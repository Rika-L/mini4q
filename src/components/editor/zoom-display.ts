const MAX_ZOOM_PERCENT = 100000;

/** 工具栏缩放百分比：损坏倍率回退 100%，极大值钳制，避免显示 NaN 或挤坏布局。 */
export function formatZoomPercent(scale: number): number {
  if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) return 100;
  return Math.min(MAX_ZOOM_PERCENT, Math.max(1, Math.round(scale * 100)));
}
