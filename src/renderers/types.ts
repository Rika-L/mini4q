import type { TrackLayout } from "@/core/geom";
import type { Camera, ScreenSize } from "@/render2d/camera";
import type { ColorMode, RendererId } from "@/state/editor-store";

export type { RendererId };

export interface Render2DOptions {
  selectedUid?: string | null;
  /** 多选时的其它选中模块，画虚线高亮 */
  selectedUids?: readonly string[];
  showGrid?: boolean;
  /** 网格间距（厘米）；江门绘制器按屏幕像素画装饰网格，这里暂只透传 */
  gridStep?: number;
  colorMode?: ColorMode;
  /** 平面图鉴用标准足迹替代三维倾斜面的俯视投影；编辑器画布不使用 */
  planFootprint?: boolean;
}

export interface RenderCanvasOptions {
  colorMode: ColorMode;
  selectedUid: string | null;
  /** 多选时的其它选中模块 */
  selectedUids?: readonly string[];
  showLabels: boolean;
  zoom: number;
  viewport: { x: number; y: number };
  /** 自由视角的水平角；不传时用渲染器默认取景 */
  previewYaw?: number;
  /** 交互中允许渲染器降低细节 */
  interactive?: boolean;
}

export interface CanvasRendererAdapter<Scene = unknown> {
  prepare(layout: TrackLayout, colorMode: ColorMode): Scene;
  createInteractiveScene(scene: Scene): Scene;
  draw(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    width: number,
    height: number,
    options: RenderCanvasOptions,
  ): void;
}

export interface TrackRenderer<Scene = unknown> {
  id: RendererId;
  label: string;
  description: string;
  capabilities: {
    freeView: boolean;
    thumbnails: boolean;
  };
  draw2D(
    ctx: CanvasRenderingContext2D,
    layout: TrackLayout,
    camera: Camera,
    size: ScreenSize,
    dpr: number,
    options: Render2DOptions,
  ): void;
  canvas: CanvasRendererAdapter<Scene>;
}
