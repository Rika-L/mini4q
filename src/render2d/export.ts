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

export function renderTrackImage(track: Track, options: RenderImageOptions = {}): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const layout: TrackLayout = analyzeTrack(track).layout;
  const { bounds } = layout.stats;
  const width = options.width ?? 1600;
  const padding = options.padding ?? 60;
  const captionHeight = options.caption ? CAPTION_HEIGHT : 0;

  const w = Math.max(1, bounds.maxX - bounds.minX);
  const h = Math.max(1, bounds.maxY - bounds.minY);
  // 说明文字占底部一条，赛道区域按剩余高度的占地比例决定画布宽高
  const contentW = width - padding * 2;
  const contentH = contentW * (h / w);
  const height = Math.round(contentH + captionHeight + padding * 2);
  const size = { width, height };

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const camera = fitCamera(bounds, width, height - captionHeight, padding);
  drawTrack(ctx, layout, camera, size, 1, {
    showGrid: options.showGrid ?? false,
    showLabels: options.showLabels ?? true,
    colorMode: options.colorMode ?? DEFAULT_COLOR_MODE,
    rendererId: options.rendererId,
    watermark: options.watermark,
  });

  if (options.caption) {
    ctx.font = '600 28px ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(options.caption, padding, height - padding - CAPTION_HEIGHT / 2 + 10);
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
