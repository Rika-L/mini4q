import { buildLayout, type TrackLayout } from "@/core/geom";
import type { Track } from "@/core/model/types";
import type { RendererId } from "@/state/editor-store";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import { getPlanLayout } from "./jiangmen-2d";
import { fitCamera } from "./camera";
import { drawTrack } from "./draw";
import { DEFAULT_COLOR_MODE } from "./height-color";
import { truncateToWidth } from "./truncate-text";

/**
 * 把整条赛道画到一张离屏画布上，用于导出图片和生成缩略图。
 * 只能在浏览器里调用（需要 document）。
 */

export interface RenderImageOptions {
  /** 画布长边的像素数，短边按赛道占地比例计算 */
  width?: number;
  /** 赛道四周留白（像素） */
  padding?: number;
  /** 右下角的水印文字 */
  watermark?: string;
  /** 底部的说明文字（如赛道名称与统计），留空则不画 */
  caption?: string;
  showGrid?: boolean;
  showLabels?: boolean;
  colorMode?: "family" | "height";
  rendererId?: RendererId;
  /** 已求解的布局；提供时跳过内部重复的 analyzeTrack。 */
  layout?: TrackLayout;
}

/** 底部说明区域的高度（像素） */
const CAPTION_HEIGHT = 96;
const UI_FONT_FAMILY = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
/** 导出画布最大高度：极端高宽比的赛道按比例整体缩小，避免生成上亿像素导致浏览器内存溢出 */
const MAX_IMAGE_HEIGHT = 4000;
/** 导出画布最大宽度：与非有限回退一样防止异常 width 生成超大画布撑爆内存。 */
const MAX_IMAGE_WIDTH = 4000;
/** 图注与水印并排时需要的最小画布宽度，避免极小导出请求生成必然重叠的文字区。 */
export const MIN_IMAGE_WIDTH = 200;

/** width/padding 统一钳制：imageLayout 与 fitCamera 必须拿到完全一致的尺寸口径。 */
function safeImageSize(width: number, padding: number): { width: number; padding: number } {
  const safeWidth = Number.isFinite(width) ? Math.max(MIN_IMAGE_WIDTH, Math.min(MAX_IMAGE_WIDTH, width)) : 1600;
  // 上下留白也计入总高度；再按高度上限留出一个像素内容区，避免总高度突破 MAX_IMAGE_HEIGHT。
  const maxPadding = Math.max(0, Math.min(safeWidth / 2 - 0.5, (MAX_IMAGE_HEIGHT - CAPTION_HEIGHT - 1) / 2));
  const safePadding = Number.isFinite(padding) ? Math.max(0, Math.min(padding, maxPadding)) : 0;
  return { width: safeWidth, padding: safePadding };
}

/**
 * 导出取景边界：江门渲染器用标准平面足迹（PLAN_CATALOG）绘制，部分模块的
 * 实际占地大于核心几何 bounds。取两者并集，避免赛道底部/右侧被画布裁掉。
 */
export function renderedBounds(layout: TrackLayout) {
  // 布局统计可能来自导入/持久化数据；容器缺失或类型错误时按无核心包围盒处理，
  // 继续用平面足迹取景，避免读 stats.bounds 让整张导出图失败。
  const core = layout?.stats?.bounds;
  const coreFinite = !!core && typeof core === "object"
    && Number.isFinite(core.minX) && Number.isFinite(core.maxX)
    && Number.isFinite(core.minY) && Number.isFinite(core.maxY);
  const fallback = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  try {
    const klLayout = getPlanLayout(layout);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let meshIndex = 0; meshIndex < klLayout.meshes.length; meshIndex++) {
      const mesh = klLayout.meshes[meshIndex]!;
      const points = mesh.points ?? [];
      for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
        const point = points[pointIndex]!;
        const x = point.x / CM_TO_UNITS;
        const y = point.y / CM_TO_UNITS;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return coreFinite ? core : fallback;
    return {
      minX: coreFinite ? Math.min(core.minX, minX) : minX,
      maxX: coreFinite ? Math.max(core.maxX, maxX) : maxX,
      minY: coreFinite ? Math.min(core.minY, minY) : minY,
      maxY: coreFinite ? Math.max(core.maxY, maxY) : maxY,
    };
  } catch {
    return coreFinite ? core : fallback;
  }
}

/** 导出画布的尺寸分段：赛道内容区 + 底部说明区 */
export function imageLayout(bounds: { minX: number; maxX: number; minY: number; maxY: number }, width: number, padding: number, hasCaption: boolean) {
  const finiteBounds = Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX)
    && Number.isFinite(bounds.minY) && Number.isFinite(bounds.maxY);
  const w = finiteBounds ? Math.max(1, bounds.maxX - bounds.minX) : 1;
  const h = finiteBounds ? Math.max(1, bounds.maxY - bounds.minY) : 1;
  const captionHeight = hasCaption ? CAPTION_HEIGHT : 0;
  const { width: safeWidth, padding: safePadding } = safeImageSize(width, padding);
  let contentW = Math.max(1, safeWidth - safePadding * 2);
  let contentH = finiteBounds ? contentW * (h / w) : contentW;
  // 内容区过高时，按比例缩小内容区（宽度也缩），总高不超过上限
  // 留白接近半宽时可用高度会被扣成负数；至少保留一行内容像素，避免导出负尺寸画布。
  const maxContentH = Math.max(1, MAX_IMAGE_HEIGHT - captionHeight - safePadding * 2);
  if (contentH > maxContentH) {
    const scale = maxContentH / contentH;
    contentH = maxContentH;
    contentW *= scale;
  }
  const contentWidth = Math.round(contentW + safePadding * 2);
  // 赛道内容区 + caption 区 + 四周留白；内容区高度明确不含 caption
  // 极宽极扁的赛道按宽高比算出的 contentH 可能不足半像素，四舍五入成 0 会导出零高内容区。
  const contentHeight = Math.max(1, Math.round(contentH));
  const total = contentHeight + captionHeight + safePadding * 2;
  return {
    width: Math.max(1, contentWidth),
    height: total,
    contentHeight,
    captionHeight,
  };
}

/**
 * 底部说明的自适应字号：保证长赛道名与统计文字一起也能放进可用宽度。
 * 用 28px 实测字符宽度估算，倍数与实际渲染接近；最小降到 14px 再截断。
 */
export function fitCaptionFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, fontFamily: string): { font: string; size: number } {
  const safeWidth = Number.isFinite(maxWidth) ? Math.max(0, maxWidth) : 0;
  let size = 28;
  while (size > 14) {
    ctx.font = `600 ${size}px ${fontFamily}`;
    // 测量宽度可能来自损坏的 Canvas/外部 measureText；非有限值无法说明文本超宽，
    // 不能让 NaN <= safeWidth 恒为 false 把字号误压到下限。
    const measured = ctx.measureText(text).width;
    if (!Number.isFinite(measured) || measured <= safeWidth) break;
    size -= 2;
  }
  ctx.font = `600 ${size}px ${fontFamily}`;
  return { font: ctx.font, size };
}

export function renderTrackImage(track: Track, options: RenderImageOptions = {}): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const layout: TrackLayout = options.layout ?? buildLayout(track);
  const bounds = renderedBounds(layout);
  const width = options.width ?? 1600;
  const padding = options.padding ?? 60;
  const image = imageLayout(bounds, width, padding, !!options.caption);
  const { width: imageWidth, height, contentHeight: contentAreaHeight } = image;
  const { padding: safePadding } = safeImageSize(width, padding);
  // 赛道只画在上方的内容区，caption 占底部一条。若把相机按完整高度居中，
  // 赛道底部会压到 caption 上，所以绘制用「扣掉 caption」的虚拟画布高度。
  const size = { width: imageWidth, height: contentAreaHeight };

  const canvas = document.createElement("canvas");
  canvas.width = imageWidth;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const camera = fitCamera(bounds, imageWidth, contentAreaHeight, safePadding);
  drawTrack(ctx, layout, camera, size, 1, {
    showGrid: options.showGrid ?? false,
    showLabels: options.showLabels ?? true,
    colorMode: options.colorMode ?? DEFAULT_COLOR_MODE,
    rendererId: options.rendererId,
  });

  // caption 区紧接内容区与 padding 之后；中心留在说明区内，距底边至少 padding
  const captionCenterY = contentAreaHeight + safePadding + CAPTION_HEIGHT / 2;
  if (options.caption) {
    // 说明区预留水印位置，避免长赛道说明与水印重叠
    const watermarkWidth = options.watermark ? 190 : 0;
    const captionMaxWidth = Math.max(120, imageWidth - safePadding * 2 - watermarkWidth);
    fitCaptionFont(ctx, options.caption, captionMaxWidth, UI_FONT_FAMILY);
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
      // 字号降到最小时仍放不下的极长文本，按像素宽度截断并加省略号（二分查找，避免逐字符测量）
      const text = truncateToWidth(options.caption, captionMaxWidth, (value) => ctx.measureText(value).width);
      ctx.fillText(text, safePadding, captionCenterY);
  }

  // 水印放在说明区右上角，与赛道本体和说明文字分离，避免贴边/重叠
  if (options.watermark) {
    ctx.font = `13px ${UI_FONT_FAMILY}`;
    ctx.fillStyle = "rgba(100, 116, 139, 0.7)";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const watermarkY = options.caption
      ? captionCenterY
      : height - 16;
    ctx.fillText(options.watermark, imageWidth - safePadding, watermarkY);
  }

  return canvas;
}

/** 画布转为 PNG 的二进制数据 */
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

