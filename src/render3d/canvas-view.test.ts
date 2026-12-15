import { describe, expect, it } from "vitest";
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  CANVAS_YAW_DRAG_SCALE,
  clampCanvasViewport,
  clampCanvasZoom,
  createCanvasFreeView,
  normalizeCanvasYaw,
  panCanvasViewport,
  updatePointerRecord,
  wheelZoomFactor,
  zoomCanvasViewport,
} from "./canvas-view";

describe("Canvas 自由视角", () => {
  it("缩放限制在渲染器允许的范围内", () => {
    expect(clampCanvasZoom(0.2)).toBe(CANVAS_MIN_ZOOM);
    expect(clampCanvasZoom(1.5)).toBe(1.5);
    expect(clampCanvasZoom(9)).toBe(CANVAS_MAX_ZOOM);
    expect(clampCanvasZoom(Number.NaN)).toBe(CANVAS_MIN_ZOOM);
  });

  it("缩放为 1 时忽略平移，放大后按画布边界夹紧", () => {
    expect(clampCanvasViewport(800, 600, 1, { x: 100, y: -100 })).toEqual({ x: 0, y: 0 });
    expect(clampCanvasViewport(800, 600, 2, { x: 1000, y: -1000 })).toEqual({ x: 400, y: -300 });
  });

  it("滚轮缩放时锚点保持在同一屏幕位置", () => {
    const width = 800;
    const height = 600;
    const pointer = { x: 600, y: 150 };
    const viewport = zoomCanvasViewport(width, height, 1, 2, { x: 0, y: 0 }, pointer);
    const anchorBeforeX = pointer.x - width / 2 - 0;
    const anchorAfterX = pointer.x - width / 2 - viewport.x;
    expect(anchorAfterX).toBeCloseTo(anchorBeforeX * 2, 6);
    expect(viewport.x).toBe(-200);
    expect(viewport.y).toBe(150);
  });

  it("非法指针坐标不会把 NaN 写进缩放视口", () => {
    const out = { x: 0, y: 0 };
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(zoomCanvasViewport(800, 600, 1, 2, { x: 0, y: 0 }, { x: bad, y: bad }, out)).toEqual({ x: 0, y: 0 });
    }
  });

  it("拖动平移在夹紧边界内生效", () => {
    expect(panCanvasViewport(800, 600, 2, { x: 0, y: 0 }, 100, -50)).toEqual({ x: 100, y: -50 });
  });

  it("画布尺寸非法时视口归零而非产生 NaN", () => {
    for (const size of [Number.NaN, Number.POSITIVE_INFINITY, -100]) {
      expect(clampCanvasViewport(size, size, 2, { x: 100, y: -100 })).toEqual({ x: 0, y: 0 });
      expect(clampCanvasViewport(size, 600, 2, { x: 100, y: -100 })).toEqual({ x: 0, y: -100 });
      expect(clampCanvasViewport(800, size, 2, { x: 100, y: -100 })).toEqual({ x: 100, y: 0 });
      expect(panCanvasViewport(size, size, 2, { x: 0, y: 0 }, 10, 10)).toEqual({ x: 0, y: 0 });
    }
  });

  it("旋转角度归一化，重置视角回到固定画法默认值", () => {
    expect(normalizeCanvasYaw(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 6);
    expect(createCanvasFreeView()).toEqual({ yaw: Math.PI / 5, zoom: 1, viewport: { x: 0, y: 0 } });
  });

  it("旋转角度归一化为 +0，避免 -0 污染视角状态", () => {
    for (const yaw of [0, -0, -Math.PI * 2, Math.PI * 2]) {
      const normalized = normalizeCanvasYaw(yaw);
      expect(Object.is(normalized, -0)).toBe(false);
      expect(JSON.stringify({ yaw: normalized })).toBe('{"yaw":0}');
    }
  });

  it("拖动旋转灵敏度约为每像素 0.23 度", () => {
    expect((CANVAS_YAW_DRAG_SCALE * 180) / Math.PI).toBeCloseTo(0.229, 3);
  });

  it("滚轮非法 delta 不改变缩放，正常 delta 上滚放大下滚缩小", () => {
    expect(wheelZoomFactor(Number.NaN)).toBe(1);
    expect(wheelZoomFactor(Number.POSITIVE_INFINITY)).toBe(1);
    expect(wheelZoomFactor(-120)).toBeGreaterThan(1);
    expect(wheelZoomFactor(120)).toBeLessThan(1);
  });

  it("原地更新指针时仍返回相对上一帧的位移", () => {
    const record = { x: 10, y: 20 };
    expect(updatePointerRecord(record, 25, 12)).toEqual({ dx: 15, dy: -8 });
    expect(record).toEqual({ x: 25, y: 12 });
    expect(updatePointerRecord(record, 25, 12)).toEqual({ dx: 0, dy: 0 });
  });

  it("非有限指针坐标不会污染指针记录与后续位移", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const record = { x: 10, y: 20 };
      expect(updatePointerRecord(record, bad, 30)).toEqual({ dx: 0, dy: 10 });
      expect(record).toEqual({ x: 10, y: 30 });
      expect(updatePointerRecord(record, 14, bad)).toEqual({ dx: 4, dy: 0 });
      expect(record).toEqual({ x: 14, y: 30 });
    }
  });

  it("损坏的视口容器按零视口处理而不抛错", () => {
    for (const bad of [null, undefined, 42]) {
      expect(() => clampCanvasViewport(800, 600, 2, bad as never)).not.toThrow();
      expect(clampCanvasViewport(800, 600, 2, bad as never)).toEqual({ x: 0, y: 0 });
      expect(() => panCanvasViewport(800, 600, 2, bad as never, 10, 10)).not.toThrow();
      expect(panCanvasViewport(800, 600, 2, bad as never, 10, 10)).toEqual({ x: 10, y: 10 });
      expect(() => zoomCanvasViewport(800, 600, 1, 2, bad as never, { x: 100, y: 100 })).not.toThrow();
    }
  });

  it("损坏的指针记录不会把 NaN 写进位移", () => {
    for (const bad of [null, undefined, 42]) {
      expect(() => updatePointerRecord(bad as never, 25, 12)).not.toThrow();
      const delta = updatePointerRecord(bad as never, 25, 12);
      expect(Number.isFinite(delta.dx) && Number.isFinite(delta.dy)).toBe(true);
    }
    const record = { x: Number.NaN, y: 20 };
    expect(updatePointerRecord(record, 25, 12)).toEqual({ dx: 25, dy: -8 });
    expect(record).toEqual({ x: 25, y: 12 });
  });
});
