"use client";

import { useEffect, useMemo, useRef } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { fitCamera } from "@/render2d/camera";
import { drawTrack } from "@/render2d/draw";
import type { MeshColorMode } from "@/render3d/geometry";
import { drawPieceIsometric } from "@/render3d/isometric";

export interface PiecePreviewProps {
  defId: string;
  view: "2d" | "3d";
  colorMode?: MeshColorMode;
  className?: string;
}

/**
 * 单个零件的静态预览：2D 直接复用编辑器画布，3D 用同一份采样做等轴测投影。
 * 两张图都是 Canvas 2D，列表里可以一次平铺几十个而不创建 WebGL 上下文。
 */
export function PiecePreview({ defId, view, colorMode = "height", className }: PiecePreviewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => {
    const def = getPieceDef(defId);
    return def ? buildPiecePreviewLayout(def) : null;
  }, [defId]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || !layout) return;

    const render = () => {
      const rect = wrap.getBoundingClientRect();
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
      if (view === "2d") {
        const camera = fitCamera(layout.stats.bounds, width, height, 10, 1.6);
        drawTrack(ctx, layout, camera, { width, height }, dpr, {
          showGrid: false,
          showLabels: false,
          colorMode,
          planFootprint: true,
        });
      } else {
        drawPieceIsometric(ctx, layout, width, height, dpr, colorMode);
      }
    };

    const observer = new ResizeObserver(render);
    observer.observe(wrap);
    render();
    return () => observer.disconnect();
  }, [layout, colorMode, view]);

  return (
    <div ref={wrapRef} className={className ?? "absolute inset-0"} role="img" aria-label={`${defId} ${view} 预览`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
