import { buildLayout } from "@/core/geom";
import { defaultTrack } from "@/core/presets";
import type { Track } from "@/core/model/types";
import { fitCamera, zoomCamera, type Camera } from "@/render2d/camera";
import { create } from "zustand";

/**
 * 编辑器状态：赛道数据、选中项和 2D 视图。
 * 编辑动作与撤销重做在后续步骤里加入。
 *
 * 约定：画布拖动、缩放时只改这里的 camera，画布组件通过订阅来重绘，
 * 不让 React 跟着每一次指针移动重新渲染。
 */

interface Viewport {
  width: number;
  height: number;
}

interface EditorState {
  track: Track;
  selectedUid: string | null;
  camera: Camera;
  /** 画布的像素尺寸（CSS 像素） */
  viewport: Viewport;
  /** 是否显示网格 */
  showGrid: boolean;
  setTrack: (track: Track) => void;
  select: (uid: string | null) => void;
  setCamera: (camera: Camera) => void;
  setViewport: (width: number, height: number) => void;
  toggleGrid: () => void;
  /** 让整条赛道适应窗口 */
  fitToView: () => void;
  /** 以画布中心为基准缩放，factor 大于 1 为放大 */
  zoomBy: (factor: number) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  track: defaultTrack(),
  selectedUid: null,
  camera: { scale: 1, x: 0, y: 0 },
  viewport: { width: 0, height: 0 },
  showGrid: true,

  setTrack: (track) => set({ track, selectedUid: null }),
  select: (uid) => set({ selectedUid: uid }),
  setCamera: (camera) => set({ camera }),
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setViewport: (width, height) => {
    const prev = get().viewport;
    if (prev.width === width && prev.height === height) return;
    set({ viewport: { width, height } });
  },

  fitToView: () => {
    const { viewport, track } = get();
    if (viewport.width === 0 || viewport.height === 0) return;
    const bounds = buildLayout(track).stats.bounds;
    set({ camera: fitCamera(bounds, viewport.width, viewport.height) });
  },

  zoomBy: (factor) => {
    const { camera, viewport } = get();
    if (viewport.width === 0 || viewport.height === 0) return;
    const center = { x: viewport.width / 2, y: viewport.height / 2 };
    set({ camera: zoomCamera(camera, factor, center, viewport) });
  },
}));
