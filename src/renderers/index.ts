import { kunlunRenderer } from "./kunlun";
import { nativeRenderer } from "./native";
import type { RendererId, TrackRenderer } from "./types";

/** 渲染器注册表：默认昆仑，自研渲染器通过切换按钮启用 */
export const RENDERERS: Record<RendererId, TrackRenderer<unknown>> = {
  kunlun: kunlunRenderer as unknown as TrackRenderer<unknown>,
  native: nativeRenderer as unknown as TrackRenderer<unknown>,
};

export const RENDERER_IDS: RendererId[] = ["kunlun", "native"];

export function getRenderer(id: RendererId | undefined): TrackRenderer<unknown> {
  return RENDERERS[id ?? "kunlun"] ?? RENDERERS.kunlun;
}

export type {
  CanvasRendererAdapter,
  Render2DOptions,
  RenderCanvasOptions,
  RendererId,
  TrackRenderer,
} from "./types";
