import { drawTrack3D, type KLVisualScene } from "@/kunlun";
import { buildKunlunVisual } from "@/kunlun/adapter";
import { mirrorVisualY } from "@/kunlun/mirror-visual";
import { createInteractiveLod } from "@/render3d/canvas-lod";
import { drawKunlunTrack2D } from "@/render2d/kunlun-2d";
import type { RenderCanvasOptions, TrackRenderer } from "./types";

/**
 * 昆仑适配器：外部只看到统一的 TrackRenderer 接口，
 * 解包模块、字符串补丁与取色钩子全部留在适配器内部。
 */
export const kunlunRenderer: TrackRenderer<KLVisualScene> = {
  id: "kunlun",
  label: "昆仑引擎",
  description: "原版昆仑 Canvas 画法，默认渲染器",
  capabilities: { freeView: true, thumbnails: true },

  draw2D: (ctx, layout, camera, size, dpr, options) => {
    drawKunlunTrack2D(ctx, layout, camera, size, dpr, options);
  },

  canvas: {
    // Canvas 的昆仑投影 y 向下，与 2D 视图（y 向上）左右相反；绘制前镜像场景对齐 2D。
    prepare: (layout, colorMode) => mirrorVisualY(buildKunlunVisual(layout, colorMode)),
    createInteractiveScene: (scene) => createInteractiveLod(scene),
    draw: (ctx, scene: KLVisualScene, width: number, height: number, options: RenderCanvasOptions) => {
      const sceneToDraw = options.previewYaw === undefined ? scene : { ...scene, previewYaw: options.previewYaw };
      drawTrack3D(ctx, width, height, sceneToDraw, {
        moduleCount: scene.moduleCount,
        selectedModuleId: options.selectedUid ?? "",
        showDifficultyLabels: options.showLabels,
        overlay: false,
        difficultyToggle: false,
        zoomControls: false,
        showConnections: false,
        zoom: options.zoom,
        viewport: options.viewport,
      });
    },
  },
};
