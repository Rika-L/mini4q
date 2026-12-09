import { kunlunRenderer } from "./kunlun";
import type { TrackRenderer } from "./types";

/**
 * TypeScript 移植版的渲染器入口。
 *
 * 当前阶段先复用昆仑适配器的输出，保证切换按钮不会改变画面；
 * 后续把昆仑原始数据层、几何求解、场景构建与绘制逐层改写成可维护的 TS，
 * 每一层都通过和昆仑原始输出对比后再切换过来。
 */
export const nativeRenderer: TrackRenderer = {
  ...kunlunRenderer,
  id: "native",
  label: "TS 移植版",
  description: "昆仑原始逻辑的 TypeScript 移植（渐进替换中）",
};
