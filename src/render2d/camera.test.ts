import { describe, expect, it } from "vitest";
import { fitCamera, panCamera, screenToWorld, worldToScreen, zoomCamera } from "./camera";

const size = { width: 800, height: 600 };
const square = { minX: -30, maxX: 390, minY: -30, maxY: 390 };

describe("2D 相机", () => {
  it("缩放比例为 1 时，1 厘米对应 1 像素，y 向下与昆仑原生一致", () => {
    const camera = { scale: 1, x: 0, y: 0 };
    expect(worldToScreen(camera, { x: 100, y: 50 }, size)).toEqual({ x: 500, y: 350 });
  });

  it("世界坐标与屏幕坐标可以互相转换", () => {
    const camera = { scale: 1.5, x: 120, y: -60 };
    const p = { x: 33, y: 77 };
    const screen = worldToScreen(camera, p, size);
    expect(screenToWorld(camera, screen, size)).toEqual(p);
  });

  it("适应窗口时范围完整可见并居中", () => {
    const camera = fitCamera(square, size.width, size.height, 50);
    const minX = worldToScreen(camera, { x: square.minX, y: 0 }, size).x;
    const maxX = worldToScreen(camera, { x: square.maxX, y: 0 }, size).x;
    const minY = worldToScreen(camera, { x: 0, y: square.minY }, size).y;
    const maxY = worldToScreen(camera, { x: 0, y: square.maxY }, size).y;
    expect(minX).toBeGreaterThanOrEqual(50);
    expect(maxX).toBeLessThanOrEqual(750);
    expect(minY).toBeGreaterThanOrEqual(50);
    expect(maxY).toBeLessThanOrEqual(550);
    expect(camera.x).toBe(180);
    expect(camera.y).toBe(180);
  });

  it("以鼠标位置为中心缩放时，鼠标下的世界坐标不动", () => {
    const camera = { scale: 1, x: 0, y: 0 };
    const anchor = { x: 600, y: 200 };
    const before = screenToWorld(camera, anchor, size);
    const after = screenToWorld(zoomCamera(camera, 2, anchor, size), anchor, size);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("缩放范围有上下限", () => {
    const camera = { scale: 1, x: 0, y: 0 };
    const anchor = { x: 0, y: 0 };
    expect(zoomCamera(camera, 1e6, anchor, size).scale).toBe(20);
    expect(zoomCamera(camera, 1e-6, anchor, size).scale).toBe(0.05);
  });

  it("非有限缩放因子回退到最小比例且不产生 NaN 中心", () => {
    const camera = { scale: 1, x: 10, y: -20 };
    const anchor = { x: 400, y: 300 };
    for (const factor of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const next = zoomCamera(camera, factor, anchor, size);
      expect(next.scale).toBe(0.05);
      expect(Number.isFinite(next.x)).toBe(true);
      expect(Number.isFinite(next.y)).toBe(true);
    }
  });

  it("向右拖动时画面内容向右移动", () => {
    const camera = { scale: 2, x: 0, y: 0 };
    const next = panCamera(camera, 20, -10);
    // 拖动 20 像素，相当于世界中心向左移动 10 厘米；y 向下，拖动 -10 使中心上移 5 厘米
    expect(next.x).toBe(-10);
    expect(next.y).toBe(5);
    expect(worldToScreen(next, { x: 0, y: 0 }, size).x).toBeGreaterThan(size.width / 2);
  });

  it("非有限拖动量保持相机不变", () => {
    const camera = { scale: 2, x: 10, y: -20 };
    for (const delta of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(panCamera(camera, delta, 0)).toBe(camera);
      expect(panCamera(camera, 0, delta)).toBe(camera);
    }
  });

  it("非有限相机中心在缩放与平移后回到原点", () => {
    for (const center of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const camera = { scale: 1, x: center, y: -20 };
      expect(panCamera(camera, 10, 0)).toMatchObject({ x: -10, y: -20 });
      expect(zoomCamera(camera, 2, { x: 600, y: 300 }, size)).toMatchObject({ x: 100, y: -20 });
    }
  });

  it("缩放到上下限被钳制时仍把非有限中心归零", () => {
    for (const center of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const atMax = { scale: 20, x: center, y: -20 };
      expect(zoomCamera(atMax, 2, { x: 600, y: 300 }, size)).toMatchObject({ scale: 20, x: 0, y: -20 });
      const atMin = { scale: 0.05, x: center, y: -20 };
      expect(zoomCamera(atMin, 0.5, { x: 600, y: 300 }, size)).toMatchObject({ scale: 0.05, x: 0, y: -20 });
    }
  });

  it("非法缩放的相机在平移后仍保持有限中心", () => {
    for (const scale of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      const camera = { scale, x: 10, y: -20 };
      const next = panCamera(camera, 20, -10);
      expect(Number.isFinite(next.x)).toBe(true);
      expect(Number.isFinite(next.y)).toBe(true);
      expect(next.scale).toBe(0.05);
    }
  });

  it("非法基准缩放的相机在缩放后仍保持有限中心", () => {
    for (const scale of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      const camera = { scale, x: 10, y: -20 };
      const next = zoomCamera(camera, 2, { x: 600, y: 300 }, size);
      expect(Number.isFinite(next.x)).toBe(true);
      expect(Number.isFinite(next.y)).toBe(true);
      expect(Number.isFinite(next.scale)).toBe(true);
    }
  });

  it("非法缩放被钳制时平移仍以有限比例移动相机", () => {
    for (const scale of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      const camera = { scale, x: 10, y: -20 };
      const next = panCamera(camera, 20, -10);
      expect(next.x).toBeCloseTo(-390);
      expect(next.y).toBeCloseTo(180);
      expect(next.scale).toBe(0.05);
    }
  });

  it("非有限缩放锚点不会污染相机中心", () => {
    const camera = { scale: 1, x: 10, y: -20 };
    for (const anchor of [{ x: Number.NaN, y: 300 }, { x: 400, y: Number.POSITIVE_INFINITY }]) {
      const next = zoomCamera(camera, 2, anchor, size);
      expect(Number.isFinite(next.x)).toBe(true);
      expect(Number.isFinite(next.y)).toBe(true);
    }
  });

  it("非有限世界点不会产生 NaN 屏幕坐标", () => {
    const camera = { scale: 1, x: 10, y: -20 };
    for (const point of [{ x: Number.NaN, y: 50 }, { x: 100, y: Number.POSITIVE_INFINITY }]) {
      const screen = worldToScreen(camera, point, size);
      expect(Number.isFinite(screen.x)).toBe(true);
      expect(Number.isFinite(screen.y)).toBe(true);
    }
  });

  it("零或非有限缩放的相机在屏幕/世界互转时仍产生有限坐标", () => {
    for (const scale of [0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const camera = { scale, x: 10, y: -20 };
      const screen = worldToScreen(camera, { x: 33, y: 77 }, size);
      const world = screenToWorld(camera, { x: 400, y: 300 }, size);
      for (const value of [screen.x, screen.y, world.x, world.y]) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("缺失或非对象的点/画布容器不抛错，坐标保持有限", () => {
    const camera = { scale: 1, x: 10, y: -20 };
    for (const bad of [null, undefined, 42, "point"]) {
      for (const screen of [worldToScreen(camera, bad as never, size), screenToWorld(camera, bad as never, size)]) {
        expect(Number.isFinite(screen.x)).toBe(true);
        expect(Number.isFinite(screen.y)).toBe(true);
      }
      for (const badSize of [null, undefined, 42, "size"]) {
        const screen = worldToScreen(camera, { x: 100, y: 50 }, badSize as never);
        const world = screenToWorld(camera, { x: 400, y: 300 }, badSize as never);
        for (const value of [screen.x, screen.y, world.x, world.y]) expect(Number.isFinite(value)).toBe(true);
      }
      const zoomed = zoomCamera(camera, 2, bad as never, size);
      expect(Number.isFinite(zoomed.x)).toBe(true);
      expect(Number.isFinite(zoomed.y)).toBe(true);
    }
  });
});

describe("相机非法包围盒", () => {
  it("无穷大bounds不产生NaN相机", () => {
    const camera = fitCamera({ minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }, 800, 600);
    expect(Number.isFinite(camera.scale)).toBe(true);
    expect(Number.isFinite(camera.x)).toBe(true);
    expect(Number.isFinite(camera.y)).toBe(true);
    expect(camera.x).toBe(0);
    expect(camera.y).toBe(0);
  });

  it("缺失或非对象包围盒回退到原点，不让取景抛 TypeError", () => {
    for (const bad of [null, undefined, 42, "bounds"]) {
      let camera: ReturnType<typeof fitCamera> | undefined;
      expect(() => { camera = fitCamera(bad as never, 800, 600); }).not.toThrow();
      expect(camera).toMatchObject({ x: 0, y: 0 });
      expect(Number.isFinite(camera!.scale)).toBe(true);
    }
  });

  it("非有限 maxScale 回退到默认上限", () => {
    for (const limit of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const camera = fitCamera(square, size.width, size.height, 32, limit);
      expect(Number.isFinite(camera.scale)).toBe(true);
      expect(camera.scale).toBeLessThanOrEqual(20);
    }
  });

  it("负边距与非有限边距按 0 处理，不小于正常留白视野", () => {
    const zero = fitCamera(square, size.width, size.height, 0);
    for (const padding of [-100, Number.NaN, Number.POSITIVE_INFINITY]) {
      const camera = fitCamera(square, size.width, size.height, padding);
      expect(camera.scale).toBe(zero.scale);
      expect(Number.isFinite(camera.x)).toBe(true);
      expect(Number.isFinite(camera.y)).toBe(true);
    }
  });
});
