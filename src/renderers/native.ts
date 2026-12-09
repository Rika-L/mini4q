import type { TrackFaces } from "@/render3d/geometry";
import { drawNativeTrack2D } from "./native/draw2d";
import { createNativeInteractiveScene, drawNativeCanvas, prepareNativeScene } from "./native/canvas";
import type { TrackRenderer } from "./types";

/**
 * 自研渲染器：2D 先复用项目自己的几何画法，Canvas 走自研投影。
 * 后续用自有足迹数据替换 2D 的方块画法，不触碰昆仑适配器。
 */
export const nativeRenderer: TrackRenderer<TrackFaces> = {
  id: "native",
  label: "自研引擎",
  description: "不依赖昆仑解包代码的渐进替代渲染器",
  capabilities: { freeView: true, thumbnails: false },

  draw2D: (ctx, layout, camera, size, dpr, options) => {
    drawNativeTrack2D(ctx, layout, camera, size, dpr, options);
  },

  canvas: {
    prepare: prepareNativeScene,
    createInteractiveScene: createNativeInteractiveScene,
    draw: drawNativeCanvas,
  },
};
