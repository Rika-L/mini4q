import type { Point } from "@/core/geom";

/**
 * 难点说明的标签布局（纯函数，屏幕坐标）。
 *
 * 每个难点模块带一个写有名称的标签，用引线指向模块中点。
 * 标签优先放在赛道外侧（远离赛道中心的方向），放不下时按角度依次尝试，
 * 直到不与其他标签、不被赛道模块遮挡为止。
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelItem {
  text: string;
  /** 引线指向的点（模块中点） */
  target: Point;
  /** 从赛道中心指向该模块的单位方向，标签优先沿这个方向摆放 */
  outward: Point;
}

export interface LabelBox {
  text: string;
  /** 标签矩形 */
  rect: Rect;
  /** 引线在标签上的起点（矩形边上离目标最近的点） */
  anchor: Point;
  target: Point;
}

export interface LabelOptions {
  /** 标签高度（像素） */
  height?: number;
  /** 标签近端与目标点的最小距离（像素） */
  gap?: number;
  /** 标签之间、标签与障碍物之间的最小间距（像素） */
  padding?: number;
  /** 可用区域，标签尽量不超出 */
  bounds?: Rect;
}

/** 尝试的方向：先正外侧，再向两侧展开 */
const ANGLES = [0, 25, -25, 50, -50, 75, -75, 100, -100, 135, -135, 180];
const ANGLE_VECTORS = ANGLES.map((degrees) => {
  const radians = (degrees * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
});

const defaults = { height: 22, gap: 14, padding: 6 };
/** 选项来自调用方数据；非有限值会让矩形与引线坐标变成 NaN，退化为默认值。 */
function finiteOption(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}
const candidateRectScratch: Rect = { x: 0, y: 0, w: 0, h: 0 };
const candidateCenterScratch: Point = { x: 0, y: 0 };
const candidateDirScratch: Point = { x: 0, y: 0 };

function blockedBy(rect: Rect, rects: Rect[], padding: number): boolean {
  for (let index = 0; index < rects.length; index++) {
    if (intersects(rect, rects[index]!, padding)) return true;
  }
  return false;
}

export function layoutLabels(
  items: LabelItem[],
  measure: (text: string) => number,
  obstacles: Rect[],
  options: LabelOptions = {},
): LabelBox[] {
  const height = finiteOption(options.height, defaults.height);
  const gap = finiteOption(options.gap, defaults.gap);
  const padding = finiteOption(options.padding, defaults.padding);
  // 标签项与障碍物来自布局/持久化数据；损坏的容器不能让整块标注渲染抛 TypeError。
  const safeItems = Array.isArray(items) ? items : [];
  const safeObstacles = Array.isArray(obstacles) ? obstacles : [];
  // bounds 来自视口尺寸，异常值会让 inside 全 false、clampRect 产出 NaN 坐标；
  // 此时忽略约束，保证标签仍以有限坐标可见。
  const bounds = options.bounds && Number.isFinite(options.bounds.x) && Number.isFinite(options.bounds.y)
    && Number.isFinite(options.bounds.w) && Number.isFinite(options.bounds.h)
    && options.bounds.w > 0 && options.bounds.h > 0
    ? options.bounds
    : undefined;
  // 障碍物来自布局包围盒/导入数据；非有限矩形会让 intersects 全部返回 false，
  // 使标签穿过障碍。过滤后保持有效障碍的相对顺序不变。
  const validObstacles: Rect[] = [];
  for (let index = 0; index < safeObstacles.length; index++) {
    const rect = safeObstacles[index]!;
    if (rect && typeof rect === "object"
      && Number.isFinite(rect.x) && Number.isFinite(rect.y) && Number.isFinite(rect.w) && Number.isFinite(rect.h)) {
      validObstacles.push(rect);
    }
  }
  const placed: LabelBox[] = [];
  const measuredWidths = new Map<string, number>();
  // 不复制 obstacles：调用方可能复用它，标签矩形单独收集，检查时一起遍历。
  const placedRects: Rect[] = [];

  for (let itemIndex = 0; itemIndex < safeItems.length; itemIndex++) {
    const item = safeItems[itemIndex]!;
    // 标签项来自布局/持久化数据；空项或基本类型不能进入坐标计算，否则整块标注渲染失败。
    if (!item || typeof item !== "object") continue;
    const target = item.target;
    const text = item.text;
    // 标签文本来自布局/持久化数据；非字符串会让 measure 抛错，或把非法值传给 fillText。
    if (typeof text !== "string") continue;
    // 非法坐标会让标签矩形与引线变成 NaN，进而在 SVG/Canvas 上画出不可见或异常图形。
    if (!target || typeof target !== "object" || !item.outward || typeof item.outward !== "object"
      || !Number.isFinite(target.x) || !Number.isFinite(target.y)
      || !Number.isFinite(item.outward.x) || !Number.isFinite(item.outward.y)) continue;
    let textWidth = measuredWidths.get(text);
    if (textWidth === undefined) {
      textWidth = measure(text);
      if (!Number.isFinite(textWidth) || textWidth < 0) textWidth = 0;
      measuredWidths.set(text, textWidth);
    }
    const w = textWidth + 16;
    const length = Math.hypot(item.outward.x, item.outward.y);
    // 外方向为零向量（如难点模块恰在赛道包围盒中心）时，所有候选方向都会塌成 (0,0)，
    // 标签直接盖在目标点上；给一个固定的向上方向，让候选角度仍能在四周展开避让。
    const baseX = Number.isFinite(length) && length > 0 ? item.outward.x / length : 0;
    const baseY = Number.isFinite(length) && length > 0 ? item.outward.y / length : -1;
    let chosen: LabelBox | null = null;

    for (let angleIndex = 0; angleIndex < ANGLE_VECTORS.length; angleIndex++) {
      const angle = ANGLE_VECTORS[angleIndex]!;
      const dir = candidateDirScratch;
      dir.x = baseX * angle.cos - baseY * angle.sin;
      dir.y = baseX * angle.sin + baseY * angle.cos;
      // 标签中心离目标的距离：近端留出 gap
      const reach = gap + Math.max((Math.abs(dir.x) * w) / 2, (Math.abs(dir.y) * height) / 2) + (w + height) / 4;
      const center = candidateCenterScratch;
      center.x = target.x + dir.x * reach;
      center.y = target.y + dir.y * reach;
      const rect = candidateRectScratch;
      rect.x = center.x - w / 2;
      rect.y = center.y - height / 2;
      rect.w = w;
      rect.h = height;
      if (bounds && !inside(rect, bounds)) continue;
      if (blockedBy(rect, validObstacles, padding) || blockedBy(rect, placedRects, padding)) continue;
      chosen = { text, rect: { ...rect }, anchor: edgePoint(center, rect, target), target };
      break;
    }

    if (!chosen) {
      // 所有方向都被挡住时，放到更远的外侧，保证标签一定可见
      const reach = gap + 60 + w / 2;
      const center = candidateCenterScratch;
      center.x = target.x + baseX * reach;
      center.y = target.y + baseY * reach;
      // 可用区域比标签本身还窄时，先收缩到区域内；否则 clampRect 会让标签越出右/下边界。
      const fallbackW = bounds ? Math.min(w, bounds.w) : w;
      const fallbackH = bounds ? Math.min(height, bounds.h) : height;
      const rect = { x: center.x - fallbackW / 2, y: center.y - fallbackH / 2, w: fallbackW, h: fallbackH };
      if (bounds) clampRect(rect, bounds);
      chosen = {
        text,
        rect,
        anchor: edgePoint({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }, rect, target),
        target,
      };
    }
    placed.push(chosen);
    placedRects.push(chosen.rect);
  }

  return placed;
}

/** 从矩形中心朝目标方向的射线与矩形边的交点 */
function edgePoint(center: Point, rect: Rect, target: Point): Point {
  const dx = target.x - center.x;
  const dy = target.y - center.y;
  if (dx === 0 && dy === 0) return { x: center.x, y: center.y + rect.h / 2 };
  const t = Math.min(Math.abs(dx) > 0 ? rect.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? rect.h / 2 / Math.abs(dy) : Infinity);
  return { x: center.x + dx * t, y: center.y + dy * t };
}

export function intersects(a: Rect, b: Rect, padding = 0): boolean {
  return a.x <= b.x + b.w + padding && b.x <= a.x + a.w + padding && a.y <= b.y + b.h + padding && b.y <= a.y + a.h + padding;
}

function inside(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/** 把矩形整体移入可用区域；比区域还宽时靠左上角对齐，仍保持尺寸不变。 */
function clampRect(rect: Rect, bounds: Rect): void {
  rect.x = Math.max(bounds.x, Math.min(rect.x, bounds.x + bounds.w - rect.w));
  rect.y = Math.max(bounds.y, Math.min(rect.y, bounds.y + bounds.h - rect.h));
}
