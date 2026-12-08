"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { analyzeTrack, pickPiece } from "@/core/geom";
import { drawTrack } from "@/render2d/draw";
import { useEditorStore } from "@/state/editor-store";
import { useCanvasGestures } from "./use-canvas-gestures";

/**
 * 2D 画布。赛道或选中项变化时重绘；相机变化通过订阅 store 重绘，不经过 React 渲染。
 */
export function TrackCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const track = useEditorStore((state) => state.track);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const showGrid = useEditorStore((state) => state.showGrid);
  const setViewport = useEditorStore((state) => state.setViewport);
  const analysis = useMemo(() => analyzeTrack(track), [track]);
  const select = useEditorStore((state) => state.select);
  const { layout } = analysis;
  const onTap = useCallback(
    (point: { x: number; y: number }) => {
      select(pickPiece(layout, point)?.piece.uid ?? null);
    },
    [layout, select],
  );
  const gestures = useCanvasGestures(canvasRef, { onTap });

  /** 已经为哪条赛道做过「适应窗口」 */
  const fittedTrackId = useRef<string | null>(null);

  // 画布尺寸：跟随容器，使用 CSS 像素，绘制时再乘以设备像素比
  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      setViewport(Math.round(rect.width), Math.round(rect.height));
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [setViewport]);

  // 首次拿到尺寸时让整条赛道适应窗口
  const hasSize = useEditorStore((state) => state.viewport.width > 0 && state.viewport.height > 0);
  useEffect(() => {
    if (!hasSize || fittedTrackId.current === track.id) return;
    fittedTrackId.current = track.id;
    useEditorStore.getState().fitToView();
  }, [hasSize, track.id]);

  // 重绘：赛道或选中项变化时直接重绘，相机和画布尺寸变化时通过订阅重绘
  useEffect(() => {
    let frame = 0;
    const render = () => {
      frame = 0;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { camera, viewport } = useEditorStore.getState();
      if (viewport.width === 0 || viewport.height === 0) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.round(viewport.width * dpr);
      const height = Math.round(viewport.height * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawTrack(ctx, layout, camera, viewport, dpr, { selectedUid, showGrid });
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(render);
    };
    schedule();
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (state.camera !== previous.camera || state.viewport !== previous.viewport) schedule();
    });
    return () => {
      unsubscribe();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [layout, selectedUid, showGrid]);

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none select-none"
        style={{ cursor: "grab" }}
        {...gestures.handlers}
      />
    </div>
  );
}
