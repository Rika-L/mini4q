import { jiangmenRenderer } from "./jiangmen";
import type { RendererId, TrackRenderer } from "./types";

/** 渲染器注册表：当前只保留江门四驱联盟内核，接口保持可扩展 */
export const RENDERERS: Record<RendererId, TrackRenderer<unknown>> = {
  jiangmen: jiangmenRenderer as unknown as TrackRenderer<unknown>,
};

export const RENDERER_IDS: RendererId[] = ["jiangmen"];

export function getRenderer(id: RendererId | undefined): TrackRenderer<unknown> {
  const key = id ?? "jiangmen";
  return Object.prototype.hasOwnProperty.call(RENDERERS, key) ? RENDERERS[key] : RENDERERS.jiangmen;
}

export type {
  CanvasRendererAdapter,
  Render2DOptions,
  RenderCanvasOptions,
  RendererId,
  TrackRenderer,
} from "./types";
