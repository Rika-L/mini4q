"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import type { TrackLayout } from "@/core/geom";
import { getRenderer, type RendererId } from "@/renderers";
import { measureDraw, measurePrepare, recordPrepare } from "@/state/perf-store";
import { Button } from "@/components/ui/button";
import {
  CANVAS_YAW_DRAG_SCALE,
  clampCanvasZoom,
  createCanvasFreeView,
  normalizeCanvasYaw,
  panCanvasViewport,
  updatePointerRecord,
  wheelZoomFactor,
  zoomCanvasViewport,
  type CanvasFreeView,
} from "./canvas-view";
import type { MeshColorMode } from "./geometry";
import type { RenderCanvasOptions } from "@/renderers/types";

export interface CanvasTrackSceneProps {
  layout: TrackLayout;
  selectedUid: string | null;
  /** 多选时的其它选中模块 */
  selectedUids?: readonly string[];
  /** 是否显示难点模块的名称标注 */
  showLabels?: boolean;
  /** 开启后可拖动旋转、缩放和平移江门四驱联盟画法 */
  freeView?: boolean;
  /** 高度色用项目全局海拔着色；家族色恢复数据库取色 */
  colorMode?: MeshColorMode;
  /** 渲染器：江门四驱联盟 */
  rendererId?: RendererId;
}

/** 静态缓存键编码：长度前缀避免不同 uid 组合拼出同一个字符串。 */
export function encodeCanvasStaticKey(selectedUid: string | null, selectedUids?: readonly string[]): string {
  // 空字符串也是合法的 piece uid；用真值判断会与 null 共用「未选中」缓存键。
  const head = encodeUid(selectedUid);
  if (!selectedUids?.length) return `${head}|`;
  return `${head}|${selectedUids.map(encodeUid).join(",")}`;
}

function encodeUid(uid: unknown): string {
  return typeof uid === "string" ? `${uid.length}:${uid}` : "?";
}

interface PointerRecord {
  x: number;
  y: number;
  pan: boolean;
}

interface CanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 固定视角的零视口：渲染选项每帧构造，复用同一对象避免无谓分配。 */
const ZERO_VIEWPORT = { x: 0, y: 0 };
const renderOptions: RenderCanvasOptions = {
  colorMode: "height",
  selectedUid: null,
  showLabels: true,
  zoom: 1,
  viewport: ZERO_VIEWPORT,
};

/**
 * Canvas 视图：运行江门四驱联盟的 Canvas 渲染管线。
 *
 * 性能要点：
 * 1. 所有重绘合并到 requestAnimationFrame，快速拖动时每帧最多绘制一次；
 * 2. 指针坐标从缓存的画布矩形换算，pointermove 不再触发浏览器强制回流；
 * 3. 固定视角结果缓存到离屏画布，选中不变时直接贴图，跳过自动选角与逐面绘制；
 * 4. 选中/标注等高频 props 走 ref，避免重建事件监听与 ResizeObserver。
 *
 * 自由视角只接管 previewYaw / zoom / viewport，不改渲染内核，俯仰角仍由画法决定。
 */
export function CanvasTrackScene({ layout, selectedUid, selectedUids, showLabels = true, freeView = false, colorMode = "height", rendererId = "jiangmen" }: CanvasTrackSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<() => void>(() => {});
  const viewRef = useRef<CanvasFreeView>(createCanvasFreeView());
  const previousFreeViewRef = useRef(freeView);
  const rectRef = useRef<CanvasRect>({ left: 0, top: 0, width: 0, height: 0 });
  const staticCacheRef = useRef<{ canvas: HTMLCanvasElement; key: string } | null>(null);
  const staticKeyRef = useRef<{ uid: string | null; uids: readonly string[] | undefined; key: string } | null>(null);
  /** 选中列表引用未变时复用编码结果，避免每帧重复拼接 uid 字符串。 */
  const staticKeyFor = (uid: string | null, uids: readonly string[] | undefined): string => {
    const cached = staticKeyRef.current;
    if (cached && cached.uid === uid && cached.uids === uids) return cached.key;
    const key = encodeCanvasStaticKey(uid, uids);
    staticKeyRef.current = { uid, uids, key };
    return key;
  };
  /** 让缓存内容失效但保留离屏画布，避免布局切换时反复分配上下文。 */
  const invalidateStaticCache = () => {
    const cache = staticCacheRef.current;
    if (cache) cache.key = "";
  };
  const renderer = getRenderer(rendererId);
  const preparedVisual = useMemo(
    () =>
      measurePrepare(
        () => renderer.canvas.prepare(layout, colorMode),
        (result) => (result as unknown as { faces?: unknown[] }).faces?.length ?? 0,
      ),
    [renderer, layout, colorMode],
  );
  const visual = preparedVisual.result;

  // store 写入必须放在渲染之后，否则会在 CanvasTrackScene 渲染期间更新 PerfIndicator。
  useEffect(() => {
    recordPrepare(preparedVisual.prepareMs, preparedVisual.faces, rendererId);
  }, [preparedVisual, rendererId]);

  /** 拖动期间的简化场景：把 2.7 万面压到千级，避免每帧 7 万次路径调用 */
  const interactiveVisual = useMemo(() => renderer.canvas.createInteractiveScene(visual), [renderer, visual]);

  const stateRef = useRef({ selectedUid, selectedUids, showLabels, freeView });
  /** 交互中或交互刚结束的短暂窗口内使用简化场景；静止后恢复完整精绘 */
  const interactingRef = useRef(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 高频交互参数同步到 ref，避免重绑指针事件与 ResizeObserver。
  useEffect(() => {
    stateRef.current = { ...stateRef.current, selectedUid, selectedUids, showLabels, freeView };
    drawRef.current();
  }, [selectedUid, selectedUids, showLabels, freeView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    invalidateStaticCache();

    const pointers = new Map<number, PointerRecord>();
    const pinch: { distance: number; x: number; y: number; viewport: { x: number; y: number } } = { distance: 0, x: 0, y: 0, viewport: { x: 0, y: 0 } };
    let pinchActive = false;
    const pinchPointer = { x: 0, y: 0 };
    const ctx2d = canvas.getContext("2d");
    let lastCursor = "";
    const setCursor = (value: string) => {
      if (lastCursor === value) return;
      lastCursor = value;
      canvas.style.cursor = value;
    };

    const measure = (): CanvasRect => {
      const r = canvas.getBoundingClientRect();
      const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      rectRef.current = rect;
      return rect;
    };

    let rafId = 0;

    const renderNow = () => {
      rafId = 0;
      const rect = rectRef.current;
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width === 0 || height === 0) return;
      const ctx = ctx2d;
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { showLabels: labels, freeView: free } = stateRef.current;
      if (previousFreeViewRef.current !== free) {
        viewRef.current = createCanvasFreeView();
        previousFreeViewRef.current = free;
        invalidateStaticCache();
      }
      setCursor(free ? (pointers.size ? "grabbing" : "grab") : "default");

      const view = viewRef.current;
      const selectedUid = stateRef.current.selectedUid;
      const selectedUids = stateRef.current.selectedUids;
      // 拖动中用简化场景保证流畅，停下后恢复完整精绘；渲染器自己决定如何使用视角
      const interactive = free && interactingRef.current;
      const scene = interactive ? interactiveVisual : visual;
      const options = renderOptions;
      options.colorMode = colorMode;
      options.selectedUid = selectedUid;
      options.selectedUids = selectedUids;
      options.showLabels = labels;
      options.zoom = free ? view.zoom : 1;
      options.viewport = free ? view.viewport : ZERO_VIEWPORT;
      options.previewYaw = free ? view.yaw : undefined;
      options.interactive = interactive;

      // 固定视角内容完全静态：缓存离屏结果，跳过自动选角与逐面绘制。
      if (!free) {
        const key = `${width}x${height}x${dpr}|${labels}|${colorMode}|${rendererId}|${staticKeyFor(selectedUid, selectedUids)}`;
        const cached = staticCacheRef.current;
        if (cached?.key === key) {
          ctx.drawImage(cached.canvas, 0, 0, width, height);
          return;
        }
        // 复用同一张离屏画布：切换选中只重绘内容，不反复分配画布上下文。
        const offscreen = staticCacheRef.current?.canvas ?? document.createElement("canvas");
        offscreen.width = pixelWidth;
        offscreen.height = pixelHeight;
        const offCtx = offscreen.getContext("2d");
        if (offCtx) {
          offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          measureDraw(() => renderer.canvas.draw(offCtx, scene, width, height, options), "canvas");
          staticCacheRef.current = { canvas: offscreen, key };
          ctx.drawImage(offscreen, 0, 0, width, height);
          return;
        }
      }
      measureDraw(() => renderer.canvas.draw(ctx, scene, width, height, options), "canvas");
    };

    // 高频指针事件合并到下一帧，避免每个 pointermove 同步重绘整条赛道
    const requestRender = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(renderNow);
    };
    drawRef.current = requestRender;

    // 交互期间切到简化场景；停止 140ms 后恢复完整精绘
    const markInteracting = () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      interactingRef.current = true;
      settleTimerRef.current = setTimeout(() => {
        settleTimerRef.current = null;
        interactingRef.current = false;
        requestRender();
      }, 140);
    };

    // 从左到右：从缓存矩形换算，避免 pointermove 中调用 getBoundingClientRect
    // 返回值写入复用的 scratch：调用方要么立即消费，要么自行拷贝，不长期持有该对象
    const localPointScratch: { x: number; y: number } = { x: 0, y: 0 };
    const localPoint = (event: PointerEvent | WheelEvent) => {
      const rect = rectRef.current;
      localPointScratch.x = event.clientX - rect.left;
      localPointScratch.y = event.clientY - rect.top;
      return localPointScratch;
    };
    const pointerDelta: { dx: number; dy: number } = { dx: 0, dy: 0 };

    const updatePinch = () => {
      if (pointers.size < 2) {
        pinchActive = false;
        return;
      }
      let first: PointerRecord | undefined;
      let second: PointerRecord | undefined;
      for (const record of pointers.values()) {
        if (!first) first = record;
        else {
          second = record;
          break;
        }
      }
      if (!first || !second) return;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      const x = (first.x + second.x) / 2;
      const y = (first.y + second.y) / 2;
      if (!pinchActive) {
        pinch.distance = distance;
        pinch.x = x;
        pinch.y = y;
        pinchActive = true;
        return;
      }
      const rect = rectRef.current;
      const view = viewRef.current;
      const nextZoom = clampCanvasZoom(view.zoom * (distance / (pinch.distance || distance)));
      pinchPointer.x = x;
      pinchPointer.y = y;
      const zoomed = zoomCanvasViewport(rect.width, rect.height, view.zoom, nextZoom, view.viewport, pinchPointer, pinch.viewport);
      view.viewport = panCanvasViewport(rect.width, rect.height, nextZoom, zoomed, x - pinch.x, y - pinch.y, view.viewport);
      view.zoom = nextZoom;
      pinch.distance = distance;
      pinch.x = x;
      pinch.y = y;
      markInteracting();
      requestRender();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!stateRef.current.freeView) return;
      measure();
      canvas.setPointerCapture(event.pointerId);
      const point = localPoint(event);
      pointers.set(event.pointerId, { x: point.x, y: point.y, pan: event.button === 1 || event.button === 2 });
      pinchActive = false;
      setCursor("grabbing");
      event.preventDefault();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!stateRef.current.freeView) return;
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const point = localPoint(event);
      const delta = updatePointerRecord(previous, point.x, point.y, pointerDelta);
      if (pointers.size >= 2) {
        updatePinch();
        return;
      }
      const rect = rectRef.current;
      const view = viewRef.current;
      if (previous.pan) {
        view.viewport = panCanvasViewport(rect.width, rect.height, view.zoom, view.viewport, delta.dx, delta.dy, view.viewport);
      } else {
        // 负号让画法跟随拖动方向；灵敏度单独放在 canvas-view 中统一管理
        view.yaw = normalizeCanvasYaw(view.yaw - delta.dx * CANVAS_YAW_DRAG_SCALE);
      }
      markInteracting();
      requestRender();
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      pinchActive = false;
      setCursor(pointers.size ? "grabbing" : "grab");
    };

    const onWheel = (event: WheelEvent) => {
      if (!stateRef.current.freeView) return;
      event.preventDefault();
      // 触控板惯性滚动会高频触发，复用缓存矩形避免每次都强制重排；
      // 首帧渲染前缓存还是 0，此时才现场测量一次。
      const rect = rectRef.current.width > 0 ? rectRef.current : measure();
      const view = viewRef.current;
      const nextZoom = clampCanvasZoom(view.zoom * wheelZoomFactor(event.deltaY));
      view.viewport = zoomCanvasViewport(
        rect.width,
        rect.height,
        view.zoom,
        nextZoom,
        view.viewport,
        localPoint(event),
        view.viewport,
      );
      view.zoom = nextZoom;
      markInteracting();
      requestRender();
    };

    const onContextMenu = (event: MouseEvent) => {
      if (stateRef.current.freeView) event.preventDefault();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerEnd);
    canvas.addEventListener("pointercancel", onPointerEnd);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", onContextMenu);
    const observer = new ResizeObserver(() => {
      measure();
      requestRender();
    });
    observer.observe(canvas);
    measure();
    requestRender();

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
      drawRef.current = () => {};
    };
  }, [renderer, visual, interactiveVisual, colorMode, rendererId]);

  const resetView = () => {
    viewRef.current = createCanvasFreeView();
    drawRef.current();
  };

  return (
    <div className="absolute inset-0 bg-[#101B2B]" role="img" aria-label={freeView ? "赛道自由视角预览" : "赛道固定视角预览"}>
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ touchAction: freeView ? "none" : "auto" }}
        aria-label={freeView ? "拖动旋转赛道，滚轮缩放，右键或双指平移" : "江门四驱联盟画法固定视角赛道"}
      />
      <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300 md:block">
        {freeView ? "江门四驱联盟 · 自由视角 · 拖动旋转 · 滚轮缩放 · 右键/双指平移" : "江门四驱联盟 · Canvas 2D 固定视角"}
      </div>
      {freeView && (
        <Button
          size="icon"
          variant="secondary"
          className="absolute right-3 top-3 h-8 w-8 bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white"
          title="重置自由视角"
          aria-label="重置自由视角"
          onClick={resetView}
        >
          <RotateCcw />
        </Button>
      )}
    </div>
  );
}
