import { describe, expect, it, vi } from "vitest";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { getPieceDef } from "@/core/catalog";
import { plateFaces } from "./fixed-view";
import type { Face } from "./geometry";
import { appendProjectedPolygon, createProjector, drawPieceIsometric, fitProjection, sortFaces, YAW } from "./isometric";

function face(type: Face["type"], x: number): Face {
  return {
    type,
    color: "#ffffff",
    pieceUid: "p",
    points: [
      [x, 0, 0],
      [x, 0, 1],
      [x, 0.1, 1],
      [x, 0.1, 0],
    ],
  };
}

describe("固定视角投影", () => {
  it("非有限视角回退默认角度，不产生 NaN 投影", () => {
    const expected = createProjector(YAW, Math.PI / 6)([1, 2, 3]);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const projector of [createProjector(bad, Math.PI / 6), createProjector(YAW, bad)]) {
        const projected = projector([1, 2, 3]);
        expect(Number.isFinite(projected.x)).toBe(true);
        expect(Number.isFinite(projected.y)).toBe(true);
        expect(Number.isFinite(projected.depth)).toBe(true);
        expect(projected).toEqual(expected);
      }
    }
  });

  it("超大有限视角按周期归一化，不产生退化或 NaN 投影", () => {
    const turn = Math.PI * 2;
    for (const magnitude of [1e9, 1e30, 1e308]) {
      for (const projector of [createProjector(magnitude, 0.3), createProjector(0.3, magnitude)]) {
        const projected = projector([1, 2, 3]);
        for (const component of [projected.x, projected.y, projected.depth]) {
          expect(Number.isFinite(component)).toBe(true);
          expect(Math.abs(component)).toBeLessThan(100);
        }
      }
    }
    const expected = createProjector(0, 0.3)([1, 2, 3]);
    const wrapped = createProjector(turn * 1e9, 0.3)([1, 2, 3]);
    expect(wrapped.x).toBeCloseTo(expected.x, 5);
    expect(wrapped.y).toBeCloseTo(expected.y, 5);
    expect(wrapped.depth).toBeCloseTo(expected.depth, 5);
  });

  it("离相机近的面后画，与输入顺序无关", () => {
    const far = face("road", 0);
    const near = face("road", 1);
    expect(sortFaces([far, near])).toEqual([0, 1]);
    expect(sortFaces([near, far])).toEqual([1, 0]);
  });

  it("同一位置的墙顶线画在矮墙之后，标线画在路面之后", () => {
    const wall = face("wall", 0);
    const rail: Face = { ...wall, type: "rail" };
    expect(sortFaces([rail, wall])).toEqual([1, 0]);
    const road = face("road", 0);
    const paint: Face = { ...road, type: "paint" };
    expect(sortFaces([paint, road])).toEqual([1, 0]);
  });

  it("unknown face type keeps depths finite and does not poison the sort", () => {
    const far = face("road", 0);
    const near = face("road", 1);
    const unknown: Face = { ...face("road", 0.5), type: "???" as Face["type"] };
    const order = sortFaces([near, unknown, far]);
    expect(new Set(order)).toEqual(new Set([0, 1, 2]));
    expect(order).toEqual([2, 1, 0]);
  });

  it("prototype-chain face type does not poison the sort", () => {
    const far = face("road", 0);
    const near = face("road", 1);
    for (const type of ["__proto__", "constructor", "toString"]) {
      const weird: Face = { ...face("road", 0.5), type: type as Face["type"] };
      const order = sortFaces([near, weird, far]);
      expect(order).toEqual([2, 1, 0]);
    }
  });

  it("empty-points face does not poison the depth sort", () => {
    const far = face("road", 0);
    const near = face("road", 1);
    const empty: Face = { ...far, points: [] as never };
    const order = sortFaces([near, empty, far]);
    const valid = order.filter((index) => index !== 1);
    expect(valid).toEqual([2, 0]);
  });

  it("malformed faces and vertices do not interrupt the depth sort", () => {
    const far = face("road", 0);
    const near = face("road", 1);
    const malformed = [
      null,
      { ...far, points: null },
      { ...far, points: { length: 4 } },
      { ...far, points: [far.points[0], null, far.points[2], far.points[3]] },
    ];
    const order = sortFaces([near, ...malformed, far] as never);
    expect(new Set(order)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
    expect(order.indexOf(5)).toBeLessThan(order.indexOf(0));
  });

  it("取景：整组点落进画布并居中", () => {
    const fit = fitProjection([{ x: 0, y: 0 }, { x: 10, y: 20 }], 110, 140, 5);
    expect(fit.scale).toBeCloseTo(6.5);
    expect(fit.offsetX).toBeCloseTo(22.5);
    expect(fit.offsetY).toBeCloseTo(5);
  });

  it("非法画布尺寸、边距与空点集不会产生 NaN 取景", () => {
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, -100]) {
      for (const padding of [Number.NaN, Number.NEGATIVE_INFINITY, -5]) {
        const fit = fitProjection([{ x: 0, y: 0 }], width, 100, padding);
        expect(Number.isFinite(fit.scale)).toBe(true);
        expect(Number.isFinite(fit.offsetX)).toBe(true);
        expect(Number.isFinite(fit.offsetY)).toBe(true);
      }
    }
    const empty = fitProjection([], 100, 100, 10);
    expect(Number.isFinite(empty.scale)).toBe(true);
    expect(Number.isFinite(empty.offsetX)).toBe(true);
  });

  it("非法显式边界回退到点集而非产生 NaN", () => {
    const bad = { minX: Number.NaN, maxX: 10, minY: 0, maxY: 20 };
    const fit = fitProjection([{ x: 2, y: 4 }], 110, 140, 5, bad);
    expect(Number.isFinite(fit.scale)).toBe(true);
    expect(Number.isFinite(fit.offsetX)).toBe(true);
    expect(Number.isFinite(fit.offsetY)).toBe(true);
  });

  it("损坏的点项被跳过，不抛错也不污染取景", () => {
    const valid = { x: 2, y: 4 };
    for (const bad of [null, undefined]) {
      const fit = fitProjection([bad, valid] as never, 110, 140, 5);
      expect(Number.isFinite(fit.scale)).toBe(true);
      expect(Number.isFinite(fit.offsetX)).toBe(true);
      expect(Number.isFinite(fit.offsetY)).toBe(true);
      const alone = fitProjection([valid], 110, 140, 5);
      expect(fit).toEqual(alone);
    }
  });
});

describe("appendProjectedPolygon", () => {
  it("损坏的点数组与点项被安全跳过而不抛错", () => {
    const calls: unknown[][] = [];
    const ctx = new Proxy({}, {
      get(_target, prop) {
        return (...args: unknown[]) => { calls.push([prop, ...args]); };
      },
    }) as unknown as CanvasRenderingContext2D;
    for (const bad of [null, undefined, [null], [undefined]]) {
      expect(() => appendProjectedPolygon(ctx, bad as never, 1, 0, 0)).not.toThrow();
      expect(appendProjectedPolygon(ctx, bad as never, 1, 0, 0)).toBe(false);
    }
    expect(calls.length).toBe(0);
  });
});

describe("drawPieceIsometric", () => {
  it("畸形 layout 返回 false 而不抛错，也不触碰画布", () => {
    const ctx = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;
    for (const bad of [null, undefined, 42, "layout", {}, { pieces: null }]) {
      expect(() => drawPieceIsometric(ctx, bad as never, 200, 160, 1)).not.toThrow();
      expect(drawPieceIsometric(ctx, bad as never, 200, 160, 1)).toBe(false);
    }
    expect(ctx.setTransform).not.toHaveBeenCalled();
    expect(ctx.moveTo).not.toHaveBeenCalled();
  });

  it("非法画布尺寸或 dpr 不触碰画布", () => {
    const layout = buildPiecePreviewLayout(getPieceDef("straight-full")!);
    const ctx = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;

    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      expect(drawPieceIsometric(ctx, layout, bad, 160, 1)).toBe(false);
      expect(drawPieceIsometric(ctx, layout, 200, bad, 1)).toBe(false);
      expect(drawPieceIsometric(ctx, layout, 200, 160, bad)).toBe(false);
    }
    expect(ctx.setTransform).not.toHaveBeenCalled();
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.moveTo).not.toHaveBeenCalled();
  });
});

describe("地台", () => {
  it("由顶面边框、内嵌顶面和朝向相机的两个侧面组成", () => {
    const faces = plateFaces({ minX: -0.6, maxX: 0.6, minZ: -3, maxZ: 3, maxY: 0.1 });
    expect(faces).toHaveLength(4);
    expect(faces[0]!.points.every((point) => point[1] === -0.02)).toBe(true);
    // 侧面从台面落到台底
    for (const side of faces.slice(2)) {
      expect(Math.min(...side.points.map((point) => point[1]))).toBeCloseTo(-0.06);
    }
  });
});
