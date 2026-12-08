"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Point } from "@/core/geom";
import { panCamera, zoomCamera, screenToWorld } from "@/render2d/camera";
import { useEditorStore } from "@/state/editor-store";

/**
 * 画布的手势：单指或鼠标拖动平移，双指捏合缩放，滚轮缩放。
 * 统一用 Pointer Events，同时兼容鼠标和触摸。
 */

export interface GestureOptions {
  /** 单指或鼠标按下后没有拖动就抬起时触发，参数是点击处的世界坐标（厘米） */
  onTap?: (point: Point) => void;
}

interface PointerSpot {
  x: number;
  y: number;
}

interface Gesture {
  mode: "pan" | "pinch";
  /** 手势开始时的相机 */
  camera: ReturnType<typeof useEditorStore.getState>["camera"];
  /** 平移：起始点；捏合：两个手指的中点 */
  origin: PointerSpot;
  /** 捏合：起始的两指距离 */
  distance: number;
}

/** 超过这个像素距离才算拖动，否则视为点击 */
export const TAP_SLOP = 4;

export function useCanvasGestures(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  { onTap }: GestureOptions = {},
) {
  const pointers = useRef(new Map<number, PointerSpot>());
  const gesture = useRef<Gesture | null>(null);
  /** 本次按下后移动过的距离，用来区分点击与拖动 */
  const moved = useRef(0);
  /** 本次触摸过程中是否出现过两根手指，出现过就不算点击 */
  const multiTouch = useRef(false);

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

  const startPan = useCallback(
    (point: PointerSpot) => {
      gesture.current = { mode: "pan", camera: useEditorStore.getState().camera, origin: point, distance: 0 };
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
    };
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = localPoint(event);
      pointers.current.set(event.pointerId, point);
      moved.current = 0;
      if (pointers.current.size === 1) startPan(point);
      else if (pointers.current.size === 2) {
        multiTouch.current = true;
        startPinch();
      }
    },
    [localPoint, startPan, startPinch],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const previous = pointers.current.get(event.pointerId);
      const current = localPoint(event);
      if (!previous || !gesture.current) return;
      pointers.current.set(event.pointerId, current);
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      moved.current += Math.hypot(dx, dy);
      const { viewport, setCamera } = useEditorStore.getState();
      const g = gesture.current;

      if (g.mode === "pan") {
        setCamera(panCamera(g.camera, current.x - g.origin.x, current.y - g.origin.y));
        return;
      }

      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      // 先以起始中点为中心缩放，再跟随中点的移动平移
      const zoomed = zoomCamera(g.camera, distance / g.distance, g.origin, viewport);
      setCamera(panCamera(zoomed, mid.x - g.origin.x, mid.y - g.origin.y));
    },
    [localPoint],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const wasSingle = pointers.current.size === 1;
      pointers.current.delete(event.pointerId);
      // 单指点击（没有拖动、没有出现过第二根手指）用来选中模块
      if (wasSingle && pointers.current.size === 0 && !multiTouch.current && moved.current <= TAP_SLOP) {
        const { camera, viewport } = useEditorStore.getState();
        if (viewport.width > 0 && viewport.height > 0) onTap?.(screenToWorld(camera, localPoint(event), viewport));
      }
      if (pointers.current.size === 0) multiTouch.current = false;
      if (pointers.current.size === 1) {
      const [rest] = [...pointers.current.values()];
      gesture.current = { mode: "pan", camera: useEditorStore.getState().camera, origin: rest, distance: 0 };
    } else if (pointers.current.size === 0) {
      gesture.current = null;
    }
    },
    [localPoint, onTap],
  );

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

  /** 当前这次按下是否算拖动（而不是点击） */
  const isDragging = useCallback(() => moved.current > TAP_SLOP, []);

  return useMemo(
    () => ({
      handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
      isDragging,
    }),
    [isDragging, onPointerDown, onPointerMove, onPointerUp],
  );
}
