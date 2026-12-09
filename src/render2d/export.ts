import { analyzeTrack, type TrackLayout } from "@/core/geom";
import type { Track } from "@/core/model/types";
import type { RendererId } from "@/state/editor-store";
import { fitCamera } from "./camera";
import { drawTrack } from "./draw";
import { DEFAULT_COLOR_MODE } from "./height-color";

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
}

/** 底部说明区域的高度（像素） */
const CAPTION_HEIGHT = 64;

/** 导出画布的尺寸分段：赛道内容区 + 底部说明区 */
export function imageLayout(bounds: { minX: number; maxX: number; minY: number; maxY: number }, width: number, padding: number, hasCaption: boolean) {
  const w = Math.max(1, bounds.maxX - bounds.minX);
  const h = Math.max(1, bounds.maxY - bounds.minY);
  const captionHeight = hasCaption ? CAPTION_HEIGHT : 0;
  const contentW = width - padding * 2;
  const contentH = contentW * (h / w);
  const total = Math.round(contentH + captionHeight + padding * 2);
  return { width, height: total, contentHeight: total - captionHeight, captionHeight };
}

/**
 * 底部说明的自适应字号：保证长赛道名与统计文字一起也能放进可用宽度。
 * 用 28px 实测字符宽度估算，倍数与实际渲染接近；最小降到 14px 再截断。
 */
export function fitCaptionFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, fontFamily: string): { font: string; size: number } {
  let size = 28;
  while (size > 14) {
    ctx.font = `600 ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = `600 ${size}px ${fontFamily}`;
  return { font: ctx.font, size };
}

export function renderTrackImage(track: Track, options: RenderImageOptions = {}): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const layout: TrackLayout = analyzeTrack(track).layout;
  const { bounds } = layout.stats;
  const width = options.width ?? 1600;
  const padding = options.padding ?? 60;
  const image = imageLayout(bounds, width, padding, !!options.caption);
  const { height, contentHeight: contentAreaHeight, captionHeight } = image;
  // 赛道只画在上方的内容区，caption 占底部一条。若把相机按完整高度居中，
  // 赛道底部会压到 caption 上，所以绘制用「扣掉 caption」的虚拟画布高度。
  const size = { width, height: contentAreaHeight };

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const camera = fitCamera(bounds, width, contentAreaHeight, padding);
  drawTrack(ctx, layout, camera, size, 1, {
    showGrid: options.showGrid ?? false,
    showLabels: options.showLabels ?? true,
    colorMode: options.colorMode ?? DEFAULT_COLOR_MODE,
    rendererId: options.rendererId,
    watermark: options.watermark,
  });

  if (options.caption) {
    const fontFamily = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    fitCaptionFont(ctx, options.caption, width - padding * 2, fontFamily);
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    // 字号降到最小时仍放不下的极长文本，按像素宽度截断并加省略号
    let text = options.caption;
    if (ctx.measureText(text).width > width - padding * 2) {
      while (text.length > 1 && ctx.measureText(`${text}…`).width > width - padding * 2) text = text.slice(0, -1);
      text += "…";
    }
    ctx.fillText(text, padding, height - padding - CAPTION_HEIGHT / 2 + 10);
  }

  return canvas;
}

/** 画布转为 PNG 的二进制数据 */
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** 画布转为 PNG 的 data URL，用于缩略图 */
export function canvasToDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/png");
}
