"use client";

import { useEffect, useMemo, useRef } from "react";
import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, type MeshColorMode } from "./geometry";
import { drawFixedView } from "./fixed-view";
import { SCENE_BACKGROUND } from "./isometric";

export interface CanvasTrackSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
  /** 是否显示难点模块的名称标注 */
  showLabels?: boolean;
}

/**
 * 固定视角的赛道预览（Canvas 2D），与 2D、3D（three.js 自由环绕）并列的第三种视图。
 * 画法在 `fixed-view.ts`：与 three.js 场景共用同一份面，这里只负责画布尺寸与重绘时机。
 */
export function CanvasTrackScene({ layout, colorMode, selectedUid, showLabels = true }: CanvasTrackSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const track = useMemo(() => buildTrackFaces(layout, colorMode), [layout, colorMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const render = () => {
      // 画布铺满容器，直接按画布自身的尺寸绘制
      const rect = canvas.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width === 0 || height === 0) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      drawFixedView(ctx, track, { width, height, dpr }, { selectedUid, showLabels });
    };

    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    render();
    return () => observer.disconnect();
  }, [track, selectedUid, showLabels]);

  return (
    <div className="absolute inset-0" style={{ backgroundColor: SCENE_BACKGROUND }} role="img" aria-label="赛道固定视角预览">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300 md:block">
        Canvas 画法 · 固定视角，整条赛道自动完整显示
      </div>
    </div>
  );
}
