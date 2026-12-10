"use client";

import { useEffect, useMemo, useRef } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import type { KLVisualScene } from "@/jiangmen";
import { drawVisualIsometric } from "@/render3d/visual-isometric";
import { buildVisualSceneFor3D } from "@/render3d/visual-scene-data";

/**
 * 图鉴列表用的静态 3D 缩略图：场景与江门 Canvas、详情页 3D 同源，
 * 但只走 Canvas 2D 固定视角投影，不创建 WebGL 上下文。
 * 场景按 defId 缓存，避免每张卡片重复求解；尺寸只在 effect 内从容器读取。
 */
const visualCache = new Map<string, KLVisualScene | null>();

function getVisual(defId: string): KLVisualScene | null {
  if (visualCache.has(defId)) return visualCache.get(defId)!;
  const def = getPieceDef(defId);
  const visual = def ? buildVisualSceneFor3D(buildPiecePreviewLayout(def)) : null;
  visualCache.set(defId, visual);
  return visual;
}

export function PieceVisualThumbnail({ defId, className }: { defId: string; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visual = useMemo(() => getVisual(defId), [defId]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || !visual) return;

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
      drawVisualIsometric(ctx, visual, width, height, dpr);
    };

    const observer = new ResizeObserver(render);
    observer.observe(wrap);
    render();
    return () => observer.disconnect();
  }, [visual]);

  if (!visual) return null;
  return (
    <div ref={wrapRef} className={className ?? "absolute inset-0"} role="img" aria-label={`${defId} 立体缩略图`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
