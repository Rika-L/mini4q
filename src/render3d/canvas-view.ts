/** Canvas 预览的自由视角参数。缩放范围与江门四驱联盟渲染器一致。 */
export const CANVAS_MIN_ZOOM = 1;
export const CANVAS_MAX_ZOOM = 2;
/** 拖动旋转灵敏度：0.004 弧度/px ≈ 0.23°/px，300 px 拖动约转 69° */
export const CANVAS_YAW_DRAG_SCALE = 0.004;

export interface CanvasViewport {
  x: number;
  y: number;
}

export interface CanvasFreeView {
  /** 绕竖轴旋转角度，弧度 */
  yaw: number;
  zoom: number;
  viewport: CanvasViewport;
}

export function createCanvasFreeView(): CanvasFreeView {
  return { yaw: Math.PI / 5, zoom: CANVAS_MIN_ZOOM, viewport: { x: 0, y: 0 } };
}

/** 缩放/平移的中间视口缓冲：钳制后结果同步写入 out，不跨调用持有。 */
const viewportScratch: CanvasViewport = { x: 0, y: 0 };

export function clampCanvasZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return CANVAS_MIN_ZOOM;
  return Math.min(CANVAS_MAX_ZOOM, Math.max(CANVAS_MIN_ZOOM, zoom));
}

/** 把滚轮 delta 转成缩放倍率；非法 delta 返回 1（不缩放），避免 NaN 让视角跳到最小。 */
export function wheelZoomFactor(deltaY: number): number {
  if (!Number.isFinite(deltaY)) return 1;
  return Math.exp(-Math.max(-120, Math.min(120, deltaY)) * 0.0015);
}

export function normalizeCanvasYaw(yaw: number): number {
  if (!Number.isFinite(yaw)) return Math.PI / 5;
  const turn = Math.PI * 2;
  return ((yaw % turn) + turn) % turn;
}

/** 视口边界：缩放为 1 时不允许平移，放大后按画布尺寸夹紧。传入 out 可原地复用对象。 */
export function clampCanvasViewport(width: number, height: number, zoom: number, viewport: CanvasViewport, out: CanvasViewport = { x: 0, y: 0 }): CanvasViewport {
  const scale = clampCanvasZoom(zoom);
  if (scale === CANVAS_MIN_ZOOM) {
    out.x = 0;
    out.y = 0;
    return out;
  }
  const maxX = Math.max(0, (width * (scale - 1)) / 2);
  const maxY = Math.max(0, (height * (scale - 1)) / 2);
  out.x = Math.min(maxX, Math.max(-maxX, Number.isFinite(viewport.x) ? viewport.x : 0));
  out.y = Math.min(maxY, Math.max(-maxY, Number.isFinite(viewport.y) ? viewport.y : 0));
  return out;
}

/** 以画布内某一点为锚点缩放，锚点在缩放前后保持同一屏幕位置 */
export function zoomCanvasViewport(
  width: number,
  height: number,
  oldZoom: number,
  newZoom: number,
  viewport: CanvasViewport,
  pointer: { x: number; y: number },
  out: CanvasViewport = { x: 0, y: 0 },
): CanvasViewport {
  const from = clampCanvasZoom(oldZoom);
  const to = clampCanvasZoom(newZoom);
  if (from === to) return clampCanvasViewport(width, height, to, viewport, out);
  const ratio = to / from;
  const centerX = width / 2;
  const centerY = height / 2;
  viewportScratch.x = pointer.x - centerX - (pointer.x - centerX - viewport.x) * ratio;
  viewportScratch.y = pointer.y - centerY - (pointer.y - centerY - viewport.y) * ratio;
  return clampCanvasViewport(width, height, to, viewportScratch, out);
}

export function panCanvasViewport(
  width: number,
  height: number,
  zoom: number,
  viewport: CanvasViewport,
  dx: number,
  dy: number,
  out: CanvasViewport = { x: 0, y: 0 },
): CanvasViewport {
  viewportScratch.x = viewport.x + (Number.isFinite(dx) ? dx : 0);
  viewportScratch.y = viewport.y + (Number.isFinite(dy) ? dy : 0);
  return clampCanvasViewport(width, height, zoom, viewportScratch, out);
}

/** 原地更新指针记录，返回本帧相对上一帧的位移。传入 out 可复用结果对象。 */
export function updatePointerRecord(record: { x: number; y: number }, x: number, y: number, out: { dx: number; dy: number } = { dx: 0, dy: 0 }): { dx: number; dy: number } {
  const dx = x - record.x;
  const dy = y - record.y;
  record.x = x;
  record.y = y;
  out.dx = dx;
  out.dy = dy;
  return out;
}
