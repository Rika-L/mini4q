"use client";

import { useCallback, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { pickPiece, type Point, type TrackLayout } from "@/core/geom";
import { panCamera, zoomCamera, screenToWorld } from "@/render2d/camera";
import { useEditorStore } from "@/state/editor-store";

/**
 * 画布的手势：
 * - 按在模块上拖动：移动这个模块（后面的模块跟着走），松手时吸附
 * - 按在空处拖动：平移画布
 * - 鼠标中键拖动：始终平移画布，即使按在模块上也不选中、不拖动
 * - 双指捏合缩放，滚轮缩放；按住空格时滚轮改为平移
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
  onTap?: (point: Point, modifiers: { shiftKey: boolean; ctrlKey: boolean }) => void;
  /** 双击（没有拖动）时触发，参数是双击处的世界坐标（厘米） */
  onDoubleTap?: (point: Point) => void;
  /** 开始拖动模块 */
  onDragStart?: (uid: string, world: Point) => void;
  /** 拖动模块到某个世界坐标 */
  onDragMove?: (world: Point) => void;
  /** 松手，结束拖动模块 */
  onDragEnd?: () => void;
  /** 鼠标悬停的模块变化时触发 */
  onHover?: (uid: string | null) => void;
  /** 框选结束：参数是世界坐标矩形 */
  onBoxSelect?: (rect: { x: number; y: number; w: number; h: number }, mode: "replace" | "add" | "remove") => void;
  /** 框选进行中：屏幕坐标矩形，用于绘制选框；null 表示不在框选 */
  onBoxChange?: (rect: ScreenRect | null, mode: "replace" | "add" | "remove") => void;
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
  /** 中键按下时始终平移画布，不选中也不拖动模块 */
  middlePan: boolean;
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
  /** 按下时是否按住 Ctrl/⌘，用于非连续多选 */
  ctrlKey: boolean;
  /** 按下时是否按住 Alt，用于从框选中移出 */
  altKey: boolean;
}

/** 鼠标的点击容差 */
export const TAP_SLOP = 4;
/** 手指的点击容差：触摸抖动比鼠标大，太小会把点击误判成拖动 */
export const TOUCH_TAP_SLOP = 10;
/** 双击 / 双触的最大间隔，超过则视为两次独立点击 */
export const DOUBLE_TAP_INTERVAL_MS = 320;
/** 两次点击落在多大屏幕距离内才算双击 */
const DOUBLE_TAP_SLOP = 18;
/** 捏合中点缓冲：pointermove 高频路径避免逐帧分配临时点 */
const pinchMidScratch: PointerSpot = { x: 0, y: 0 };

export function useCanvasGestures(canvasRef: React.RefObject<HTMLCanvasElement | null>, { onTap, onDoubleTap, onDragStart, onDragMove, onDragEnd, onHover, onBoxSelect, onBoxChange, layout, pick }: GestureOptions) {
  const pointers = useRef(new Map<number, PointerSpot>());
  const gesture = useRef<Gesture | null>(null);
  /** 手势期间缓存画布矩形：pointermove 不再每次 getBoundingClientRect 触发强制布局。 */
  const rectRef = useRef<{ left: number; top: number } | null>(null);
  /** 本次按下的点击容差，触摸比鼠标更宽松 */
  const tapSlop = useRef(TAP_SLOP);
  /** 本次按下后移动过的距离，用来区分点击与拖动 */
  const moved = useRef(0);
  /** 本次触摸过程中是否出现过两根手指，出现过就不算点击 */
  const multiTouch = useRef(false);
  /** 拖动中每帧最多处理一次移动 */
  const frame = useRef(0);
  /** 上次单指点击：用于触摸双击，鼠标双击交给 onDoubleClick */
  const lastTap = useRef<{ x: number; y: number; at: number; pointerType: string } | null>(null);
  /** 最近一次触摸双击时间：浏览器可能在触摸双击后再派发原生 dblclick，用它去重 */
  const lastTouchDoubleTapAt = useRef(0);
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
      const rect = rectRef.current ?? canvasRef.current?.getBoundingClientRect();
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

  const onDoubleClick = useCallback(
    (event: React.MouseEvent<HTMLCanvasElement>) => {
      event.preventDefault();
      // 触摸双击已由 pointerup 处理；原生 dblclick 紧随其后到达时直接忽略，避免聚焦两次。
      if (Date.now() - lastTouchDoubleTapAt.current < DOUBLE_TAP_INTERVAL_MS * 2) return;
      const point = toWorld(localPoint(event));
      const uid = hitUid(point);
      if (uid) onDoubleTap?.(point);
    },
    [hitUid, localPoint, onDoubleTap, toWorld],
  );

  const startPinch = useCallback(() => {
    let a: PointerSpot | undefined;
    let b: PointerSpot | undefined;
    for (const pointer of pointers.current.values()) {
      if (!a) a = pointer;
      else {
        b = pointer;
        break;
      }
    }
    if (!a || !b) return;
    gesture.current = {
      mode: "pinch",
      middlePan: false,
      camera: useEditorStore.getState().camera,
      origin: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      world: { x: 0, y: 0 },
      uid: null,
      shiftKey: false,
      ctrlKey: false,
      altKey: false,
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
      if (event.button === 1) event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      if (pointers.current.size === 0) {
        const bounds = event.currentTarget.getBoundingClientRect();
        rectRef.current = { left: bounds.left, top: bounds.top };
      }
      const point = localPoint(event);
      pointers.current.set(event.pointerId, point);
      moved.current = 0;
      tapSlop.current = event.pointerType === "mouse" ? TAP_SLOP : TOUCH_TAP_SLOP;
      if (pointers.current.size === 1) {
        // 先记下按在哪里，等移动超过阈值再决定是拖动模块还是平移画布
        const world = toWorld(point);
        gesture.current = {
          mode: "pending",
          middlePan: event.button === 1,
          camera: useEditorStore.getState().camera,
          origin: point,
          distance: 0,
          world,
          uid: event.button === 1 ? null : hitUid(world),
          // 多选模式下点选等价于 Ctrl+点击（可跳选），空白拖动仍可框选。
          shiftKey: event.button === 1 ? false : event.shiftKey,
          ctrlKey: event.button === 1 ? false : event.ctrlKey || event.metaKey || useEditorStore.getState().multiSelectMode,
          altKey: event.button === 1 ? false : event.altKey,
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
      if (g.middlePan) {
        gesture.current = { ...g, mode: "pan" };
      } else if (g.uid) {
        gesture.current = { ...g, mode: "piece" };
        onDragStart?.(g.uid, g.world);
      } else if (g.shiftKey || g.ctrlKey || g.altKey) {
        // 空白 + Shift/Ctrl/Alt 拖动 = 框选；普通空白拖动仍是平移画布
        gesture.current = { ...g, mode: "box" };
        onBoxChange?.({ x: g.origin.x, y: g.origin.y, w: 0, h: 0 }, g.altKey ? "remove" : g.shiftKey || g.ctrlKey ? "add" : "replace");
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
          onBoxChange?.(pendingBox.current, active.altKey ? "remove" : active.shiftKey || active.ctrlKey ? "add" : "replace");
        });
        return;
      }

      let a: PointerSpot | undefined;
      let b: PointerSpot | undefined;
      for (const pointer of pointers.current.values()) {
        if (!a) a = pointer;
        else {
          b = pointer;
          break;
        }
      }
      if (!a || !b) return;
      pinchMidScratch.x = (a.x + b.x) / 2;
      pinchMidScratch.y = (a.y + b.y) / 2;
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      // 先以起始中点为中心缩放，再跟随中点的移动平移
      const zoomed = zoomCamera(active.camera, distance / active.distance, pinchMidScratch, viewport);
      setCamera(panCamera(zoomed, pinchMidScratch.x - active.origin.x, pinchMidScratch.y - active.origin.y));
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
        const pendingRect = pendingBox.current;
        pendingBox.current = null;
        onBoxChange?.(null, "replace");
        // pointercancel 是系统中断，不应改变选区。
        // 水平/垂直框选会有一维厚度为 0，任一边超过阈值就应提交，否则沿轴拖动永远选不中模块。
        if (allowTap && pendingRect && (pendingRect.w > 2 || pendingRect.h > 2)) {
          const { viewport } = useEditorStore.getState();
          const a = screenToWorld(g.camera, { x: pendingRect.x, y: pendingRect.y }, viewport);
          const b = screenToWorld(g.camera, { x: pendingRect.x + pendingRect.w, y: pendingRect.y + pendingRect.h }, viewport);
          const worldRect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
          const mode = g.altKey ? "remove" : g.shiftKey || g.ctrlKey ? "add" : "replace";
          onBoxSelect?.(worldRect, mode);
        }
      }
      // 单指点击（没有拖动、没有出现过第二根手指）用来选中或取消选中。
      // pointercancel 是系统中断（来电、手势切换），不是用户点击，不能触发选中。
      if (allowTap && wasSingle && g?.mode === "pending" && !g?.middlePan && !multiTouch.current && moved.current <= tapSlop.current) {
        onTap?.(g.world, { shiftKey: g.shiftKey, ctrlKey: g.ctrlKey });
        if (event.pointerType !== "mouse" && onDoubleTap) {
          const up = localPoint(event);
          const previous = lastTap.current;
          const isDouble = previous
            && previous.pointerType === event.pointerType
            && Date.now() - previous.at <= DOUBLE_TAP_INTERVAL_MS
            && Math.hypot(up.x - previous.x, up.y - previous.y) <= DOUBLE_TAP_SLOP;
          if (isDouble) {
            lastTap.current = null;
            lastTouchDoubleTapAt.current = Date.now();
            onDoubleTap(toWorld(up));
          } else {
            lastTap.current = { x: up.x, y: up.y, at: Date.now(), pointerType: event.pointerType };
          }
        }
      }

      if (pointers.current.size === 0) {
        gesture.current = null;
        rectRef.current = null;
        // 保留最后一次点击用于双击判定；多指手势或取消时才清空
        if (multiTouch.current) lastTap.current = null;
        multiTouch.current = false;
      } else if (pointers.current.size === 1) {
        const rest = pointers.current.values().next().value!;
        gesture.current = {
          mode: "pan",
          middlePan: false,
          camera: useEditorStore.getState().camera,
          origin: rest,
          distance: 0,
          world: { x: 0, y: 0 },
          uid: null,
          shiftKey: false,
          ctrlKey: false,
          altKey: false,
        };
      }
    },
    [flushDrag, localPoint, onBoxChange, onBoxSelect, onDoubleTap, onDragEnd, onTap, toWorld],
  );

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => endPointer(event, true), [endPointer]);
  const onPointerCancel = useCallback((event: ReactPointerEvent<HTMLCanvasElement>) => endPointer(event, false), [endPointer]);

  // 组件卸载时取消未执行的检测，避免回调写入已卸载组件
  useEffect(() => () => {
    if (hoverFrame.current) cancelAnimationFrame(hoverFrame.current);
    if (frame.current) cancelAnimationFrame(frame.current);
    if (boxFrame.current) cancelAnimationFrame(boxFrame.current);
    // 多指切换或取消时可能还没有对应的 pointerup/cancel；不释放会让浏览器
    // 继续持有隐式捕获，把后续指针事件错误地送给已卸载画布。
    const canvas = canvasRef.current;
    if (canvas) {
      for (const pointerId of pointers.current.keys()) {
        try {
          canvas.releasePointerCapture(pointerId);
        } catch {
          // 指针可能已由浏览器隐式释放；重复释放会抛错，直接忽略。
        }
      }
    }
    pointers.current.clear();
  }, []);

  // 滚轮缩放要以鼠标所在位置为中心，并且阻止页面滚动，所以用原生事件监听
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const canTakeSpace = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      if (!element) return false;
      if (element === canvas) return true;
      // 按钮、链接、输入、选择、文本域、可编辑区域、带 tabindex 的控件都要保留空格原生行为。
      if (element.isContentEditable || element.closest("button, a, input, textarea, select, [role='button'], [role='menuitem'], [tabindex]")) return false;
      return true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || !canTakeSpace(event.target)) return;
      // 对话框、菜单或 Sheet 打开时，空格要留给按钮/控件激活，不能接管为画布平移。
      const inModal = !!document.querySelector(
        '[role="dialog"][data-open], [role="alertdialog"][data-open], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]',
      );
      if (inModal) return;
      useEditorStore.getState().setSpacePan(true);
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      useEditorStore.getState().setSpacePan(false);
    };
    const onBlur = () => {
      useEditorStore.getState().setSpacePan(false);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const { camera, viewport, setCamera } = useEditorStore.getState();
      // 触控板的惯性滚动会连续触发，限制单次的变化量
      if (useEditorStore.getState().spacePan) {
        const dx = Math.max(-120, Math.min(120, event.deltaX));
        const dy = Math.max(-120, Math.min(120, event.deltaY));
        setCamera(panCamera(camera, -dx, -dy));
      } else {
        const delta = Math.max(-120, Math.min(120, event.deltaY));
        const factor = Math.exp(-delta * 0.0015);
        const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        setCamera(zoomCamera(camera, factor, anchor, viewport));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      canvas.removeEventListener("wheel", onWheel);
      useEditorStore.getState().setSpacePan(false);
    };
  }, [canvasRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onLeave = () => {
      // 悬停检测按帧合并：离开时若还有未执行的帧，它随后会拿旧坐标把已清空的高亮设回来。
      if (hoverFrame.current) {
        cancelAnimationFrame(hoverFrame.current);
        hoverFrame.current = 0;
      }
      pendingHoverPoint.current = null;
      onHover?.(null);
    };
    canvas.addEventListener("pointerleave", onLeave);
    return () => canvas.removeEventListener("pointerleave", onLeave);
  }, [canvasRef, onHover]);

  return useMemo(
    () => ({ handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onDoubleClick } }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onDoubleClick],
  );
}
