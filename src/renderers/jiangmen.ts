import { buildVisualScene, drawTrack3D, type KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "@/render3d/canvas-lod";
import { drawJiangmenTrack2D } from "@/render2d/jiangmen-2d";
import type { RenderCanvasOptions, TrackRenderer } from "./types";

/**
 * 江门四驱联盟渲染器：2D 与 Canvas 共用同一套 TypeScript 场景内核。
 * 外部只看到 TrackRenderer 接口，取景、交互与性能优化都留在本适配器内部。
 */
export const jiangmenRenderer: TrackRenderer<KLVisualScene> = {
  id: "jiangmen",
  label: "江门四驱联盟",
  description: "江门四驱联盟赛道渲染内核，TypeScript 实现",
  capabilities: { freeView: true, thumbnails: true },

  draw2D: (ctx, layout, camera, size, dpr, options) => {
    drawJiangmenTrack2D(ctx, layout, camera, size, dpr, { ...options, planFootprint: true });
  },

  canvas: {
    prepare: (layout, colorMode) => buildVisualScene(layout, colorMode),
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
