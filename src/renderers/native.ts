import type { TrackLayout } from "@/core/geom";
import { buildKunlunModules, KUNLUN_CATALOG } from "@/kunlun/adapter";
import { mirrorVisualY } from "@/kunlun/mirror-visual";
import type { KLLayout, KLVisualScene } from "@/kunlun";
import { surfaceColor } from "@/kunlun-ts/colors";
import { solveTrackLayoutTS } from "@/kunlun-ts/geometry";
import { buildTrackVisualSceneTS } from "@/kunlun-ts/scene";
import { heightColor } from "@/render2d/height-color";
import { kunlunRenderer } from "./kunlun";
import type { TrackRenderer } from "./types";

/**
 * TypeScript 移植版渲染器入口。
 *
 * 数据层、几何求解与场景构建已改用 TS 移植实现；绘制阶段仍复用昆仑 Canvas 绘制器，
 * 这样 S36～S38 可以在不改变像素输出的前提下逐层替换，默认渲染器仍是昆仑引擎。
 */
function prepareNativeVisual(layout: TrackLayout, colorMode: "family" | "height"): KLVisualScene {
  const modules = buildKunlunModules(layout);
  const solved = solveTrackLayoutTS({
    laneCount: 5,
    layoutMode: "spatial",
    modules,
    customDefinitions: KUNLUN_CATALOG,
  });

  // 与昆仑适配器保持一致：端口位置重合但高度不闭合的闭环仍按接上处理。
  for (const connection of solved.connections) {
    if (connection.connected || connection.reason !== "height-mismatch") continue;
    const from = solved.modules.find((module) => module.id === connection.from);
    const to = solved.modules.find((module) => module.id === connection.to);
    const port = connection.fromPort === "outlet" ? from?.outlet : from?.inlet;
    const other = connection.toPort === "outlet" ? to?.outlet : to?.inlet;
    if (port && other && Math.hypot(port.x - other.x, port.y - other.y) < 0.01) connection.connected = true;
  }

  const visual = buildTrackVisualSceneTS(solved as KLLayout, KUNLUN_CATALOG, {
    projectHeightColor:
      colorMode === "family"
        ? undefined
        : (z, shape, localZ, t) => {
            if (shape.key === "start" || shape.kind === "cliff") return surfaceColor(shape, localZ, t);
            return heightColor(z);
          },
  }) as unknown as KLVisualScene;

  // 与昆仑渲染器一致：Canvas 绘制前镜像 y，保持与 2D 视图同向。
  return mirrorVisualY(visual);
}

export const nativeRenderer: TrackRenderer = {
  ...kunlunRenderer,
  id: "native",
  label: "TS 移植版",
  description: "昆仑原始数据层、几何与场景构建的 TypeScript 移植",
  capabilities: { ...kunlunRenderer.capabilities, thumbnails: false },
  canvas: {
    prepare: prepareNativeVisual,
    createInteractiveScene: kunlunRenderer.canvas.createInteractiveScene,
    draw: kunlunRenderer.canvas.draw,
  },
};
