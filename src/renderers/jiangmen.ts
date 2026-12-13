import { buildVisualScene, drawTrack3D, type KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "@/render3d/canvas-lod";
import { drawJiangmenTrack2D } from "@/render2d/jiangmen-2d";
import type { RenderCanvasOptions, TrackRenderer } from "./types";
import type { Render2DOptions } from "./types";

/** 2D 绘制选项容器跨帧复用：draw2D 同步消费后立即返回，不持有该对象。 */
const draw2DOptions: Render2DOptions & { planFootprint: boolean } = { planFootprint: true };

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
    draw2DOptions.selectedUid = options.selectedUid;
    draw2DOptions.selectedUids = options.selectedUids;
    draw2DOptions.showGrid = options.showGrid;
    draw2DOptions.gridStep = options.gridStep;
    draw2DOptions.colorMode = options.colorMode;
    drawJiangmenTrack2D(ctx, layout, camera, size, dpr, draw2DOptions);
  },

  canvas: {
    prepare: (layout, colorMode) => buildVisualScene(layout, colorMode),
    createInteractiveScene: (scene) => createInteractiveLod(scene),
    draw: (ctx, scene: KLVisualScene, width: number, height: number, options: RenderCanvasOptions) => {
      drawTrack3D(ctx, width, height, scene, {
        moduleCount: scene.moduleCount,
        selectedModuleId: options.selectedUid ?? "",
        selectedModuleIds: options.selectedUids,
        showDifficultyLabels: options.showLabels,
        previewYaw: options.previewYaw,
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
