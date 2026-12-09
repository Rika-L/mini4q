"use client";

import { useEffect, useMemo, useRef } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene, drawTrack3D, type KLVisualScene } from "@/jiangmen";

/**
 * 图鉴列表页的单模型预览：与详情页 Canvas 视图同源。
 * 静态绘制一次（无自由视角、无 rAF），场景按 defId 缓存，避免 45 张卡片重复求解。
 */
const visualCache = new Map<string, KLVisualScene | null>();

function getVisual(defId: string): KLVisualScene | null {
  if (visualCache.has(defId)) return visualCache.get(defId)!;
  const def = getPieceDef(defId);
  const visual = def ? buildVisualScene(buildPiecePreviewLayout(def)) : null;
  visualCache.set(defId, visual);
  return visual;
}

export function PieceJiangmenCanvas({ defId, className }: { defId: string; className?: string }) {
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawTrack3D(ctx, width, height, visual, {
        moduleCount: visual.moduleCount,
        showDifficultyLabels: false,
        overlay: false,
        difficultyToggle: false,
        zoomControls: false,
        showConnections: false,
      });
    };

    const observer = new ResizeObserver(render);
    observer.observe(wrap);
    render();
    return () => observer.disconnect();
  }, [visual]);

  if (!visual) return null;
  return (
    <div ref={wrapRef} className={className ?? "absolute inset-0"} role="img" aria-label={`${defId} 江门四驱联盟预览`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
