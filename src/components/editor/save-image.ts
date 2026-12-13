import type { Track } from "@/core/model/types";
import type { TrackLayout } from "@/core/geom";
import type { RendererId } from "@/state/editor-store";
import { canvasToBlob, renderTrackImage } from "@/render2d/export";
import { DEFAULT_COLOR_MODE } from "@/render2d/height-color";
import { safeFileName } from "@/lib/file-name";
import { analyzeTrack } from "@/core/geom";

/**
 * 保存图片：把当前 2D 画布导出为带水印的 PNG。
 * 手机端优先调用系统分享面板，不支持时改为下载。
 */

/** 图片右下角的水印文字，做成常量方便以后换成品牌文字或 Logo */
export const WATERMARK = "迷你四驱车赛道编辑器";

export interface SaveImageOptions {
  showLabels?: boolean;
  colorMode?: "family" | "height";
  rendererId?: RendererId;
  layout?: TrackLayout;
  /** 是否优先尝试系统分享（手机端） */
  share?: boolean;
}

export async function saveTrackImage(track: Track, options: SaveImageOptions = {}): Promise<"shared" | "downloaded"> {
  const layout = options.layout ?? analyzeTrack(track).layout;
  const { stats } = layout;
  const caption = `${track.name} · ${stats.pieceCount} 个模块 · 总长 ${stats.totalLength.toFixed(2)} m · 场地 ${(stats.footprint.w / 100).toFixed(2)} × ${(stats.footprint.h / 100).toFixed(2)} m`;
  const canvas = renderTrackImage(track, {
    width: 1600,
    watermark: WATERMARK,
    caption,
    layout,
    showLabels: options.showLabels ?? true,
    colorMode: options.colorMode ?? DEFAULT_COLOR_MODE,
    rendererId: options.rendererId,
  });
  if (!canvas) throw new Error("当前浏览器无法生成图片");
  const blob = await canvasToBlob(canvas);
  if (!blob) throw new Error("图片生成失败");
  const file = new File([blob], `${safeFileName(track.name)}.png`, { type: "image/png" });

  // 只在以触摸为主要输入的设备（手机、平板）上调用系统分享；
  // 桌面浏览器和带触摸屏的电脑直接下载，它们的 share 会弹出系统面板而不是保存文件
  const touchDevice = window.matchMedia("(pointer: coarse)").matches;
  if (options.share !== false && touchDevice && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: track.name });
      return "shared";
    } catch (error) {
      // 用户取消分享时不下载
      if (error instanceof DOMException && error.name === "AbortError") return "shared";
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // 立刻 revoke 会让 Safari/Firefox 在真正读取 blob 前就丢失 URL，导致下载失败；
  // 延后到下一帧再释放，既保证下载开始又不长期占用内存。
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return "downloaded";
}
