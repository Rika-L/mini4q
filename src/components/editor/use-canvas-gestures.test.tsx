import { createElement, useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const releasePointerCapture = vi.fn();
const capturedEffects: Array<() => void | (() => void)> = [];

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void)) => {
      capturedEffects.push(effect);
    },
  };
});

vi.stubGlobal("window", {
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});
const frameCallbacks: FrameRequestCallback[] = [];
vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
  frameCallbacks.push(callback);
  return frameCallbacks.length;
});
vi.stubGlobal("cancelAnimationFrame", vi.fn());

function flushFrames() {
  while (frameCallbacks.length) frameCallbacks.shift()!(0);
}

const storeState = {
  camera: { scale: 1, x: 0, y: 0 },
  viewport: { width: 800, height: 600 },
  multiSelectMode: false,
  spacePan: false,
  setCamera: vi.fn(),
  setSpacePan: vi.fn(),
};

vi.mock("@/state/editor-store", () => ({
  useEditorStore: Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  ),
}));

import { useCanvasGestures } from "./use-canvas-gestures";

function canvasRef() {
  const canvas = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setPointerCapture: vi.fn(),
    releasePointerCapture,
  } as unknown as HTMLCanvasElement;
  return { current: canvas };
}

function pointerEvent(id: number, clientX: number, clientY: number, button = 0) {
  return {
    pointerId: id,
    clientX,
    clientY,
    button,
    buttons: 1,
    pointerType: "mouse",
    currentTarget: {
      setPointerCapture: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    },
    preventDefault: vi.fn(),
  } as never;
}

function hoverEvent(clientX: number, clientY: number) {
  return {
    pointerId: 1,
    clientX,
    clientY,
    button: 0,
    buttons: 0,
    pointerType: "mouse",
    currentTarget: {
      setPointerCapture: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    },
    preventDefault: vi.fn(),
  } as never;
}

describe("useCanvasGestures pointer capture", () => {
  it("组件卸载时释放仍被捕获的指针", () => {
    capturedEffects.length = 0;
    releasePointerCapture.mockClear();
    const ref = canvasRef();
    let handlers: ReturnType<typeof useCanvasGestures>["handlers"] | undefined;
    function Probe() {
      handlers = useCanvasGestures(ref, { layout: { pieces: [] } as never }).handlers;
      return null;
    }
    renderToStaticMarkup(createElement(Probe));
    handlers!.onPointerDown(pointerEvent(1, 100, 100));
    handlers!.onPointerDown(pointerEvent(2, 200, 200));
    expect(releasePointerCapture).not.toHaveBeenCalled();

    expect(capturedEffects.length).toBeGreaterThan(0);
    for (const effect of capturedEffects) {
      const cleanup = effect() as (() => void) | undefined;
      cleanup?.();
    }
    expect(releasePointerCapture).toHaveBeenCalledWith(1);
    expect(releasePointerCapture).toHaveBeenCalledWith(2);
  });

  it("水平框选在松手时提交选区，即使高度为零", () => {
    capturedEffects.length = 0;
    storeState.multiSelectMode = true;
    const ref = canvasRef();
    const onBoxSelect = vi.fn();
    let handlers: ReturnType<typeof useCanvasGestures>["handlers"] | undefined;
    function Probe() {
      handlers = useCanvasGestures(ref, { layout: { pieces: [] } as never, onBoxSelect }).handlers;
      return null;
    }
    renderToStaticMarkup(createElement(Probe));

    handlers!.onPointerDown(pointerEvent(1, 100, 200));
    handlers!.onPointerMove(pointerEvent(1, 300, 200));
    flushFrames();
    handlers!.onPointerUp(pointerEvent(1, 300, 200));

    expect(onBoxSelect).toHaveBeenCalledOnce();
    expect(onBoxSelect.mock.calls[0]![0]).toMatchObject({ x: -300, y: -100, w: 200, h: 0 });
    storeState.multiSelectMode = false;
  });

  it("指针离开后挂起的悬停帧不会恢复过期高亮", () => {
    capturedEffects.length = 0;
    frameCallbacks.length = 0;
    const listeners: Record<string, (event?: unknown) => void> = {};
    const canvas = {
      addEventListener: vi.fn((type: string, cb: (event?: unknown) => void) => { listeners[type] = cb; }),
      removeEventListener: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      setPointerCapture: vi.fn(),
      releasePointerCapture,
    } as unknown as HTMLCanvasElement;
    const ref = { current: canvas };
    const onHover = vi.fn();
    let handlers: ReturnType<typeof useCanvasGestures>["handlers"] | undefined;
    function Probe() {
      handlers = useCanvasGestures(ref, { layout: { pieces: [] } as never, onHover, pick: () => "piece-1" }).handlers;
      return null;
    }
    renderToStaticMarkup(createElement(Probe));
    for (const effect of capturedEffects) effect();

    // 悬停移动排入一帧，还没执行就离开画布
    handlers!.onPointerMove(hoverEvent(100, 100));
    expect(frameCallbacks.length).toBe(1);
    listeners["pointerleave"]?.();
    onHover.mockClear();

    // 挂起的帧随后执行，不应把已清空的高亮又设回来
    flushFrames();
    expect(onHover).not.toHaveBeenCalled();
  });
});
