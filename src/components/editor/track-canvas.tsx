"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analyzeTrack, pickPiece } from "@/core/geom";
import { drawTrack } from "@/render2d/draw";
import { screenToWorld } from "@/render2d/camera";
import { measureDraw } from "@/state/perf-store";
import { trackWithDrag, useEditorStore } from "@/state/editor-store";
import { CanvasContextMenu } from "./canvas-context-menu";
import { useCanvasGestures } from "./use-canvas-gestures";

/**
 * 2D 画布。赛道、选中项、悬停或拖动变化时重绘；相机变化通过订阅 store 重绘，不经过 React 渲染。
 * 拖动模块时显示的是「把被拖动模块换成当前位置」的赛道，松手后才真正写入。
 */
export function TrackCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const track = useEditorStore((state) => state.track);
  const drag = useEditorStore((state) => state.drag);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const hoverUid = useEditorStore((state) => state.hoverUid);
  const showGrid = useEditorStore((state) => state.showGrid);
  const showLabels = useEditorStore((state) => state.showLabels);
  const colorMode = useEditorStore((state) => state.colorMode);
  const rendererId = useEditorStore((state) => state.rendererId);
  const setViewport = useEditorStore((state) => state.setViewport);
  const displayTrack = useMemo(() => trackWithDrag(track, drag), [track, drag]);
  const analysis = useMemo(() => analyzeTrack(displayTrack), [displayTrack]);

  const { layout } = analysis;
  const select = useEditorStore((state) => state.select);
  const beginDrag = useEditorStore((state) => state.beginDrag);
  const moveDrag = useEditorStore((state) => state.moveDrag);
  const endDrag = useEditorStore((state) => state.endDrag);
  const setHover = useEditorStore((state) => state.setHover);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; uid: string } | null>(null);

  const onTap = useCallback(
    (point: { x: number; y: number }) => {
      select(pickPiece(layout, point)?.piece.uid ?? null);
    },
    [layout, select],
  );

  const gestures = useCanvasGestures(canvasRef, {
    layout,
    onTap,
    onDragStart: beginDrag,
    onDragMove: moveDrag,
    onDragEnd: endDrag,
    onHover: setHover,
  });

  // 右键命中模块：先选中，再在指针处打开快捷菜单；空白处关闭菜单。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const local = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const { camera, viewport } = useEditorStore.getState();
      const hit = pickPiece(layout, screenToWorld(camera, local, viewport));
      if (!hit) {
        setContextMenu(null);
        return;
      }
      select(hit.piece.uid);
      setContextMenu({ x: local.x, y: local.y, uid: hit.piece.uid });
    };
    canvas.addEventListener("contextmenu", onContextMenu);
    return () => canvas.removeEventListener("contextmenu", onContextMenu);
  }, [layout, select]);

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

  // 重绘：赛道、选中项、悬停、拖动变化时直接重绘，相机和画布尺寸变化时通过订阅重绘
  const snapPoint = drag?.target?.point ?? null;
  const draggingUid = drag?.uid ?? null;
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
      measureDraw(
        () =>
          drawTrack(ctx, layout, camera, viewport, dpr, {
            selectedUid,
            showGrid,
            showLabels,
            snapPoint,
            draggingUid,
            colorMode,
            rendererId,
            // 选中的模块已经高亮，不再叠加悬停效果
            hoverUid: hoverUid === selectedUid || hoverUid === draggingUid ? null : hoverUid,
          }),
        "2d",
      );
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
  }, [layout, selectedUid, hoverUid, showGrid, showLabels, colorMode, rendererId, snapPoint, draggingUid]);

  const cursor = drag ? "grabbing" : hoverUid ? "pointer" : "grab";

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none select-none"
        style={{ cursor }}
        {...gestures.handlers}
      />
      {contextMenu && (
        <CanvasContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          uid={contextMenu.uid}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
