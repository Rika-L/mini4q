"use client";

import { useCallback, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { pickPiece, type Point, type TrackLayout } from "@/core/geom";
import { panCamera, zoomCamera, screenToWorld } from "@/render2d/camera";
import { useEditorStore } from "@/state/editor-store";

/**
 * 画布的手势：
 * - 按在模块上拖动：移动这个模块（后面的模块跟着走），松手时吸附
 * - 按在空处拖动：平移画布
 * - 双指捏合缩放，滚轮缩放
 * - 按下后没有拖动就抬起：点击
 * 统一用 Pointer Events，同时兼容鼠标和触摸。
 */

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GestureOptions {
  /** 点击（没有拖动）时触发，参数是点击处的世界坐标（厘米） */
  onTap?: (point: Point, shiftKey: boolean) => void;
  /** 开始拖动模块 */
  onDragStart?: (uid: string, world: Point) => void;
  /** 拖动模块到某个世界坐标 */
  onDragMove?: (world: Point) => void;
  /** 松手，结束拖动模块 */
  onDragEnd?: () => void;
  /** 鼠标悬停的模块变化时触发 */
  onHover?: (uid: string | null) => void;
  /** 框选结束：参数是世界坐标矩形 */
  onBoxSelect?: (rect: { x: number; y: number; w: number; h: number }) => void;
  /** 框选进行中：屏幕坐标矩形，用于绘制选框；null 表示不在框选 */
  onBoxChange?: (rect: ScreenRect | null) => void;
  /** 当前的摆放结果，用来判断按在了哪个模块上 */
  layout: TrackLayout;
  /** 自定义命中检测：默认用几何内核轮廓，2D 画布可改用与实际绘制一致的足迹 */
  pick?: (layout: TrackLayout, point: Point) => string | null;
}

interface PointerSpot {
  x: number;
  y: number;
}

interface Gesture {
  mode: "pending" | "pan" | "pinch" | "piece" | "box";
  /** 手势开始时的相机 */
  camera: ReturnType<typeof useEditorStore.getState>["camera"];
  /** 平移：起始点；捏合：两个手指的中点 */
  origin: PointerSpot;
  /** 捏合：起始的两指距离 */
  distance: number;
  /** 按下处的世界坐标 */
  world: Point;
  /** 按下处所在的模块 */
  uid: string | null;
  /** 按下时是否按住 Shift，用于连续多选 */
  shiftKey: boolean;
}

/** 鼠标的点击容差 */
export const TAP_SLOP = 4;
/** 手指的点击容差：触摸抖动比鼠标大，太小会把点击误判成拖动 */
export const TOUCH_TAP_SLOP = 10;

export function useCanvasGestures(canvasRef: React.RefObject<HTMLCanvasElement | null>, { onTap, onDragStart, onDragMove, onDragEnd, onHover, onBoxSelect, onBoxChange, layout, pick }: GestureOptions) {
  const pointers = useRef(new Map<number, PointerSpot>());
  const gesture = useRef<Gesture | null>(null);
  /** 本次按下的点击容差，触摸比鼠标更宽松 */
  const tapSlop = useRef(TAP_SLOP);
  /** 本次按下后移动过的距离，用来区分点击与拖动 */
  const moved = useRef(0);
  /** 本次触摸过程中是否出现过两根手指，出现过就不算点击 */
  const multiTouch = useRef(false);
  /** 拖动中每帧最多处理一次移动 */
  const frame = useRef(0);
  const pendingWorld = useRef<Point | null>(null);
  /** 悬停命中检测每帧最多一次，避免快速移动时反复做 O(n) 检测 */
  const hoverFrame = useRef(0);
  const pendingHoverPoint = useRef<PointerSpot | null>(null);
  /** 框选矩形的屏幕坐标，按帧合并后上报 */
  const pendingBox = useRef<ScreenRect | null>(null);
  const boxFrame = useRef(0);

  /** 拖动过程中摆放结果会变，用 ref 让事件回调总能读到最新的 */
  const layoutRef = useRef(layout);
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);
  /** 命中函数也放进 ref，避免手势回调因为 pick 变化而重绑 */
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  }, [pick]);
  const hitUid = useCallback(
    (point: Point) => (pickRef.current ? pickRef.current(layoutRef.current, point) : (pickPiece(layoutRef.current, point)?.piece.uid ?? null)),
    [],
  );

  const localPoint = useCallback(
    (event: { clientX: number; clientY: number }): PointerSpot => {
      const rect = canvasRef.current?.getBoundingClientRect();
      return {
        x: event.clientX - (rect?.left ?? 0),
        y: event.clientY - (rect?.top ?? 0),
      };
    },
    [canvasRef],
  );

  const toWorld = useCallback(
    (point: PointerSpot): Point => {
      const { camera, viewport } = useEditorStore.getState();
      return screenToWorld(camera, point, viewport);
    },
    [],
  );

  const startPinch = useCallback(() => {
    const [a, b] = [...pointers.current.values()];
    gesture.current = {
      mode: "pinch",
      camera: useEditorStore.getState().camera,
      origin: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      world: { x: 0, y: 0 },
      uid: null,
      shiftKey: false,
    };
  }, []);

  const applyDrag = useCallback(
    (current: PointerSpot) => {
      pendingWorld.current = toWorld(current);
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (pendingWorld.current) onDragMove?.(pendingWorld.current);
      });
    },
    [onDragMove, toWorld],
  );

  /**
   * 松手时把最后一帧位置同步应用：若 rAF 还没执行就先取消并立即更新，
   * 否则 endDrag 会用上一帧的 pose 落盘，快速拖拽会看到模块回跳。
   */
  const flushDrag = useCallback(() => {
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    }
    if (pendingWorld.current) {
      onDragMove?.(pendingWorld.current);
      pendingWorld.current = null;
    }
  }, [onDragMove]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = localPoint(event);
      pointers.current.set(event.pointerId, point);
      moved.current = 0;
      tapSlop.current = event.pointerType === "mouse" ? TAP_SLOP : TOUCH_TAP_SLOP;
      if (pointers.current.size === 1) {
        // 先记下按在哪里，等移动超过阈值再决定是拖动模块还是平移画布
        const world = toWorld(point);
        gesture.current = {
          mode: "pending",
          camera: useEditorStore.getState().camera,
          origin: point,
          distance: 0,
          world,
          uid: hitUid(world),
          // 多选模式下等价于一直按住 Shift：点选扩展、空白拖动框选
          shiftKey: event.shiftKey || useEditorStore.getState().multiSelectMode,
        };
      } else if (pointers.current.size === 2) {
        // 第二根手指按下时结束模块拖动，转为缩放
        multiTouch.current = true;
        if (gesture.current?.mode === "piece") {
          flushDrag();
          onDragEnd?.();
        }
        startPinch();
      }
    },
    [flushDrag, hitUid, localPoint, onDragEnd, startPinch, toWorld],
  );

  /** 把「待定」的手势变成拖动模块或平移画布 */
  const resolve = useCallback(
    (g: Gesture) => {
      if (g.mode !== "pending") return g;
      if (g.uid) {
        gesture.current = { ...g, mode: "piece" };
        onDragStart?.(g.uid, g.world);
      } else if (g.shiftKey) {
        // 空白 + Shift 拖动 = 框选；普通空白拖动仍是平移画布
        gesture.current = { ...g, mode: "box" };
        onBoxChange?.({ x: g.origin.x, y: g.origin.y, w: 0, h: 0 });
      } else {
        gesture.current = { ...g, mode: "pan" };
      }
      return gesture.current;
    },
    [onBoxChange, onDragStart],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const previous = pointers.current.get(event.pointerId);
      // 没有按下时只做悬停提示，按帧合并
      if (!previous) {
        if (event.buttons === 0 && pointers.current.size === 0) {
          pendingHoverPoint.current = localPoint(event);
          if (hoverFrame.current) return;
          hoverFrame.current = requestAnimationFrame(() => {
            hoverFrame.current = 0;
            const point = pendingHoverPoint.current;
            if (point) onHover?.(hitUid(toWorld(point)));
          });
        }
        return;
      }
      const current = localPoint(event);
      if (!gesture.current) return;
      pointers.current.set(event.pointerId, current);
      moved.current += Math.hypot(current.x - previous.x, current.y - previous.y);
      const { viewport, setCamera } = useEditorStore.getState();
      const g = gesture.current;
      const active = moved.current > tapSlop.current ? resolve(g) : g;

      if (active.mode === "pending") return;

      if (active.mode === "piece") {
        applyDrag(current);
        return;
      }

      if (active.mode === "pan") {
        setCamera(panCamera(active.camera, current.x - active.origin.x, current.y - active.origin.y));
        return;
      }

      if (active.mode === "box") {
        // 框选矩形（屏幕坐标），按帧更新避免高频回调
        pendingBox.current = {
          x: Math.min(active.origin.x, current.x),
          y: Math.min(active.origin.y, current.y),
          w: Math.abs(current.x - active.origin.x),
          h: Math.abs(current.y - active.origin.y),
        };
        if (boxFrame.current) return;
        boxFrame.current = requestAnimationFrame(() => {
          boxFrame.current = 0;
          onBoxChange?.(pendingBox.current);
        });
        return;
      }

      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      // 先以起始中点为中心缩放，再跟随中点的移动平移
      const zoomed = zoomCamera(active.camera, distance / active.distance, active.origin, viewport);
      setCamera(panCamera(zoomed, mid.x - active.origin.x, mid.y - active.origin.y));
    },
    [applyDrag, hitUid, localPoint, onBoxChange, onHover, resolve, toWorld],
  );

  const endPointer = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>, allowTap: boolean) => {
      const wasSingle = pointers.current.size === 1;
      const g = gesture.current;
      pointers.current.delete(event.pointerId);

      if (g?.mode === "piece") {
        // 先同步应用最后一帧位置，再结束拖动，避免落盘位置落后于指针
        flushDrag();
        onDragEnd?.();
      }
      if (g?.mode === "box") {
        // 取消挂起的框选帧
        if (boxFrame.current) {
          cancelAnimationFrame(boxFrame.current);
          boxFrame.current = 0;
        }
        const rect = pendingBox.current;
        pendingBox.current = null;
        onBoxChange?.(null);
        // pointercancel 是系统中断，不应改变选区
        if (allowTap && rect && rect.w > 2 && rect.h > 2) {
          const { viewport } = useEditorStore.getState();
          const a = screenToWorld(g.camera, { x: rect.x, y: rect.y }, viewport);
          const b = screenToWorld(g.camera, { x: rect.x + rect.w, y: rect.y + rect.h }, viewport);
          onBoxSelect?.({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
        }
      }
      // 单指点击（没有拖动、没有出现过第二根手指）用来选中或取消选中。
      // pointercancel 是系统中断（来电、手势切换），不是用户点击，不能触发选中。
      if (allowTap && wasSingle && g?.mode === "pending" && !multiTouch.current && moved.current <= tapSlop.current) {
        onTap?.(g.world, g.shiftKey);
      }

      if (pointers.current.size === 0) {
        gesture.current = null;
        multiTouch.current = false;
      } else if (pointers.current.size === 1) {
        const [rest] = [...pointers.current.values()];
        gesture.current = {
          mode: "pan",
          camera: useEditorStore.getState().camera,
          origin: rest,
          distance: 0,
          world: { x: 0, y: 0 },
          uid: null,
          shiftKey: false,
        };
      }
    },
    [flushDrag, onBoxChange, onBoxSelect, onDragEnd, onTap],
  );

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => endPointer(event, true), [endPointer]);
  const onPointerCancel = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => endPointer(event, false), [endPointer]);

  // 组件卸载时取消未执行的检测，避免回调写入已卸载组件
  useEffect(() => () => {
    if (hoverFrame.current) cancelAnimationFrame(hoverFrame.current);
    if (frame.current) cancelAnimationFrame(frame.current);
    if (boxFrame.current) cancelAnimationFrame(boxFrame.current);
  }, []);

  // 滚轮缩放要以鼠标所在位置为中心，并且阻止页面滚动，所以用原生事件监听
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const { camera, viewport, setCamera } = useEditorStore.getState();
      // 触控板的惯性滚动会连续触发，限制单次的变化量
      const delta = Math.max(-120, Math.min(120, event.deltaY));
      const factor = Math.exp(-delta * 0.0015);
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      setCamera(zoomCamera(camera, factor, anchor, viewport));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [canvasRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onLeave = () => onHover?.(null);
    canvas.addEventListener("pointerleave", onLeave);
    return () => canvas.removeEventListener("pointerleave", onLeave);
  }, [canvasRef, onHover]);

  return useMemo(
    () => ({ handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel],
  );
}
