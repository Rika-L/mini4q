"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildLayout } from "@/core/geom";
import { drawTrack } from "@/render2d/draw";
import { screenToWorld } from "@/render2d/camera";
import { pickVisualPiece } from "@/render2d/visual-pick";
import { measureDraw } from "@/state/perf-store";
import { trackWithDrag, useEditorStore } from "@/state/editor-store";
import { CanvasContextMenu } from "./canvas-context-menu";
import { useCanvasGestures, type ScreenRect } from "./use-canvas-gestures";

/**
 * 2D 画布：绘制赛道与交互叠加层。
 *
 * 拖动时每帧都会生成新的显示赛道，这里只调用 buildLayout（不跑重叠校验），
 * 避免每帧做 O(n²) 的校验。相机与画布尺寸变化通过 store 订阅直接触发重绘，
 * 不经过 React 渲染；绘制参数放在 ref 里，让订阅只建立一次。
 */
export function TrackCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const track = useEditorStore((state) => state.track);
  const drag = useEditorStore((state) => state.drag);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const selection = useEditorStore((state) => state.selection);
  const hoverUid = useEditorStore((state) => state.hoverUid);
  const showGrid = useEditorStore((state) => state.showGrid);
  const multiSelectMode = useEditorStore((state) => state.multiSelectMode);
  const spacePan = useEditorStore((state) => state.spacePan);
  const gridStep = useEditorStore((state) => state.gridStep);
  const showLabels = useEditorStore((state) => state.showLabels);
  const colorMode = useEditorStore((state) => state.colorMode);
  const rendererId = useEditorStore((state) => state.rendererId);
  const setViewport = useEditorStore((state) => state.setViewport);

  const displayTrack = useMemo(() => trackWithDrag(track, drag), [track, drag]);
  const layout = useMemo(() => buildLayout(displayTrack), [displayTrack]);
  // 依赖 drag.targets 引用（存在 store 中，稳定），映射结果用 useMemo 稳定以免每次渲染重建数组
  const dragTargets = drag?.targets;
  const dragHints = drag?.hints;
  const snapPoints = useMemo(() => (dragTargets?.length ? dragTargets.map((target) => target.point) : []), [dragTargets]);
  const snapHints = useMemo(() => (dragHints?.length ? dragHints.map((target) => target.point) : []), [dragHints]);
  const draggingUid = drag?.uid ?? null;
  // 多选时，主选中画实线、其余画虚线高亮
  const selectedUids = useMemo(() => {
    if (!selection) return [];
    const from = Math.min(selection.anchor, selection.head);
    const to = Math.max(selection.anchor, selection.head);
    const indices = [...Array.from({ length: to - from + 1 }, (_, offset) => from + offset), ...(selection.extra ?? [])];
    return [...new Set(indices)]
      .filter((index) => index >= 0 && index < track.pieces.length)
      .map((index) => track.pieces[index]!.uid)
      .filter((uid) => uid !== selectedUid);
  }, [selection, track.pieces, selectedUid]);

  const select = useEditorStore((state) => state.select);
  const selectRange = useEditorStore((state) => state.selectRange);
  const toggleSelected = useEditorStore((state) => state.toggleSelected);
  const selectBoxWithMode = useEditorStore((state) => state.selectBoxWithMode);
  const beginDrag = useEditorStore((state) => state.beginDrag);
  const moveDrag = useEditorStore((state) => state.moveDrag);
  const endDrag = useEditorStore((state) => state.endDrag);
  const setHover = useEditorStore((state) => state.setHover);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; uid: string; anchor: number | null } | null>(null);
  // 框选矩形用 ref + 直接重绘，避免每次移动都触发 React 重渲染
  const boxRectRef = useRef<{ rect: ScreenRect; mode: "replace" | "add" | "remove" } | null>(null);
  // 稳定关闭回调，避免右键菜单的文档级监听器反复绑定
  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  /** 2D 画布的命中必须与绘制一致：用江门标准足迹，而不是几何内核轮廓 */
  const pick = useCallback((current: typeof layout, point: { x: number; y: number }) => pickVisualPiece(current, point), []);
  const onTap = useCallback(
    (point: { x: number; y: number }, modifiers: { shiftKey: boolean; ctrlKey: boolean }) => {
      const uid = pickVisualPiece(layout, point);
      if (modifiers.ctrlKey && uid) toggleSelected(uid);
      else if (modifiers.shiftKey && uid) selectRange(uid);
      else select(uid);
    },
    [layout, select, selectRange, toggleSelected],
  );
  const onDoubleTap = useCallback(
    (point: { x: number; y: number }) => {
      const uid = pickVisualPiece(layout, point);
      if (!uid) return;
      const index = layout.pieces.findIndex((piece) => piece.piece.uid === uid);
      if (index >= 0) useEditorStore.getState().focusPiece(index);
    },
    [layout],
  );

  const gestures = useCanvasGestures(canvasRef, {
    layout,
    pick,
    onTap,
    onDoubleTap,
    onDragStart: beginDrag,
    onDragMove: moveDrag,
    onDragEnd: endDrag,
    onHover: setHover,
    onBoxSelect: selectBoxWithMode,
    onBoxChange: (rect: ScreenRect | null, mode: "replace" | "add" | "remove") => {
      boxRectRef.current = rect ? { rect, mode } : null;
      scheduleRef.current();
    },
  });

  /** 最新布局与绘制选项：事件回调与渲染循环都从这里读取，避免重复绑定 */
  const renderRef = useRef({
    layout,
    selectedUid,
    selectedUids,
    showGrid,
    gridStep,
    showLabels,
    colorMode,
    rendererId,
    snapPoints,
    snapHints,
    draggingUid,
  });
  // hoverUid 只影响光标样式，不参与绘制，不放在这里以免触发无谓重绘
  useEffect(() => {
    renderRef.current = { layout, selectedUid, selectedUids, showGrid, gridStep, showLabels, colorMode, rendererId, snapPoints, snapHints, draggingUid };
  }, [layout, selectedUid, selectedUids, showGrid, gridStep, showLabels, colorMode, rendererId, snapPoints, snapHints, draggingUid]);

  /** 请求重绘的函数，供 store 订阅与组件更新共用 */
  const scheduleRef = useRef<() => void>(() => {});

  // 右键命中模块：先选中，再在指针处打开快捷菜单；空白处关闭菜单。
  // 用 renderRef 读取最新布局，事件只绑定一次。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const local = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const { camera, viewport } = useEditorStore.getState();
      const uid = pickVisualPiece(renderRef.current.layout, screenToWorld(camera, local, viewport));
      if (!uid) {
        setContextMenu(null);
        return;
      }
      // 右键会先把命中项设为单选；记住之前的连续选区锚点，供「选到这里」扩展选区。
      const state = useEditorStore.getState();
      const previousRange = state.selection
        ? [Math.min(state.selection.anchor, state.selection.head), Math.max(state.selection.anchor, state.selection.head)]
        : null;
      const anchor = previousRange && previousRange[0] !== previousRange[1] ? previousRange[0] : null;
      select(uid);
      setContextMenu({ x: local.x, y: local.y, uid, anchor });
    };
    canvas.addEventListener("contextmenu", onContextMenu);
    return () => canvas.removeEventListener("contextmenu", onContextMenu);
  }, [select]);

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

  // 绘制循环只建立一次：相机、尺寸变化由订阅触发，其余变化由下面的 effect 触发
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
      const state = renderRef.current;
      measureDraw(
        () =>
          drawTrack(ctx, state.layout, camera, viewport, dpr, {
            selectedUid: state.selectedUid,
            selectedUids: state.selectedUids,
            showGrid: state.showGrid,
            gridStep: state.gridStep,
            // 拖拽时隐藏难点标签：引线跟着模块乱抖，且省掉每帧的标签避让计算
            showLabels: state.showLabels && !state.draggingUid,
            snapPoints: state.snapPoints,
            snapHints: state.snapHints,
            draggingUid: state.draggingUid,
            colorMode: state.colorMode,
            rendererId: state.rendererId,
          }),
        "2d",
      );
      // 框选框：屏幕坐标虚线矩形
      const box = boxRectRef.current;
      if (box) {
        const { x, y, w, h } = box.rect;
        const color = box.mode === "remove" ? "#dc2626" : box.mode === "add" ? "#2563eb" : "#16a34a";
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = box.mode === "remove" ? "rgba(220,38,38,0.08)" : box.mode === "add" ? "rgba(37,99,235,0.08)" : "rgba(22,163,74,0.08)";
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(render);
    };
    scheduleRef.current = schedule;
    schedule();
    const unsubscribe = useEditorStore.subscribe((current, previous) => {
      if (current.camera !== previous.camera || current.viewport !== previous.viewport) schedule();
    });
    return () => {
      unsubscribe();
      scheduleRef.current = () => {};
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // 布局或绘制选项变化时请求重绘；悬停只改光标，不重绘赛道
  useEffect(() => {
    scheduleRef.current();
  }, [layout, selectedUid, selectedUids, showGrid, gridStep, showLabels, colorMode, rendererId, snapPoints, snapHints, draggingUid]);

  const cursor = spacePan ? (drag ? "grabbing" : "grab") : drag ? "grabbing" : hoverUid ? "pointer" : multiSelectMode ? "crosshair" : "grab";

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
          anchor={contextMenu.anchor}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
}
