import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import { distanceToPolyline, pointInPolygon } from "@/core/geom/polygon";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import { getPlanLayout } from "./jiangmen-2d";
import { pickVisualPiece } from "./visual-pick";

/**
 * 2D 画布命中最小的回归：画布用江门标准足迹绘制，命中检测必须与之同源。
 * 彩虹换道器曾因内核轮廓只到 x=90cm、绘制拱形到 x=150cm，导致右半边点不到。
 */
describe("visual-pick", () => {
  it("损坏的拾取点返回未命中而不抛错", () => {
    const layout = { pieces: [], modules: [] } as never;
    for (const bad of [null, undefined, 42, "bad", {}, { x: Number.NaN, y: 0 }]) {
      expect(() => pickVisualPiece(layout, bad as never)).not.toThrow();
      expect(pickVisualPiece(layout, bad as never)).toBeNull();
    }
  });

  it("every piece is pickable along its drawn centerline", () => {
    for (const def of getCatalog(5)) {
      const layout = buildLayout({ ...createTrack(), pieces: [createPiece(def.id)] });
      const solvedModule = buildTrackLayout(layout, PLAN_CATALOG).modules[0]!;
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const point = solvedModule.centerline[Math.floor((solvedModule.centerline.length - 1) * t)]!;
        const world = { x: point.x / 1.2, y: point.y / 1.2 };
        expect(pickVisualPiece(layout, world), `${def.id}@${t}`).not.toBeNull();
      }
    }
  });

  it("rainbow arch outer edge is pickable", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("rainbow-changer")] });
    // 绘制拱形右端 x≈150cm，内核轮廓只到 90cm；这里覆盖 90～150cm 的可见区域
    for (const world of [{ x: 120, y: 4 }, { x: 136, y: 35 }, { x: 138, y: 52 }]) {
      expect(pickVisualPiece(layout, world), `${world.x},${world.y}`).not.toBeNull();
    }
  });

  it("picks by centerline tolerance outside filled polygons", () => {
    const piece = createPiece("straight-full");
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    // 模块入口外侧 2cm：不在填充多边形内，但落在中心线 4cm 容差内。
    expect(pickVisualPiece(layout, { x: -2, y: 0 }, 4)).toBe(piece.uid);
  });

  it("empty canvas picks nothing", () => {
    expect(pickVisualPiece(buildLayout(createTrack()), { x: 0, y: 0 })).toBeNull();
  });

  it("非有限指针坐标不会命中任何模块", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    for (const x of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(pickVisualPiece(layout, { x, y: 0 })).toBeNull();
    }
    expect(pickVisualPiece(layout, { x: 0, y: Number.NEGATIVE_INFINITY })).toBeNull();
  });

  it("非有限容差按零处理，不会让远处坐标误命中", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    const far = { x: 5000, y: 5000 };
    for (const tolerance of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(pickVisualPiece(layout, far, tolerance)).toBeNull();
    }
  });

  it("损坏的边界或中心线容器不会让拾取抛错", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    const module = getPlanLayout(layout).modules[0]!;
    // 对象拥有 length 但不是真数组：edges[i] 为 undefined，toCm 里 point.x 抛错。
    module.boundaries = { 0: null, 1: null, length: 2 } as never;
    expect(() => pickVisualPiece(layout, { x: 0, y: 0 }, 4)).not.toThrow();
    // 边界损坏后仍能靠中心线容差命中或返回 null，但绝不能中断 hover 渲染。
    expect(() => pickVisualPiece(layout, { x: 0, y: 0 }, 0)).not.toThrow();

    const layout2 = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    const module2 = getPlanLayout(layout2).modules[0]!;
    module2.centerline = null as never;
    expect(() => pickVisualPiece(layout2, { x: 0, y: 0 }, 4)).not.toThrow();
  });

  it("中心线里的坏点被忽略，其余可见轮廓仍可命中且不产生 NaN 坐标", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    const module = getPlanLayout(layout).modules[0]!;
    const midpoint = Math.floor(module.centerline.length / 2);
    const goodPoint = { ...module.centerline[midpoint]! };
    module.centerline[midpoint] = null as never;
    module.centerline[midpoint + 1] = { x: Number.NaN, y: Number.POSITIVE_INFINITY } as never;

    const world = { x: goodPoint.x / CM_TO_UNITS, y: goodPoint.y / CM_TO_UNITS };
    expect(() => pickVisualPiece(layout, world, 4)).not.toThrow();
    expect(pickVisualPiece(layout, world, 4)).not.toBeNull();
  });

  it("边界数组里的单个空点被忽略，不让 hover 命中检测抛错", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("straight-full")] });
    const module = getPlanLayout(layout).modules[0]!;
    const edges = module.boundaries;
    expect(edges.length).toBeGreaterThanOrEqual(2);
    const good = { ...edges[0]![0]! };
    // 第一条边界里混入一个空点；其余轮廓仍应可命中。
    edges[0]![0] = null as never;
    edges[0]![1] = good;

    expect(() => pickVisualPiece(layout, { x: good.x / CM_TO_UNITS, y: good.y / CM_TO_UNITS }, 4)).not.toThrow();
  });

  it("repeated picks on the same layout stay stable", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("rainbow-changer")] });
    // 命中几何按 layout 缓存；重复拾取必须给出与首次一致的结果。
    const point = { x: 136, y: 35 };
    const first = pickVisualPiece(layout, point);
    expect(first).not.toBeNull();
    for (let i = 0; i < 5; i++) expect(pickVisualPiece(layout, point)).toBe(first);
  });

  it("包围盒预筛与逐模块遍历给出相同结果", () => {
    const layout = buildLayout({
      ...createTrack(),
      pieces: ["start", "straight-full", "corner-90", "rainbow-changer", "cliff-15"].map((id, index) =>
        createPiece(id, { uid: `piece-${index}` }),
      ),
    });
    const solved = buildTrackLayout(layout, PLAN_CATALOG);
    const bruteForce = (point: { x: number; y: number }, tolerance: number) => {
      for (let i = solved.modules.length - 1; i >= 0; i--) {
        const solvedModule = solved.modules[i]!;
        const edges = solvedModule.boundaries;
        for (let j = 0; j + 1 < edges.length; j++) {
          const polygon = [...edges[j]!, ...[...edges[j + 1]!].reverse()].map((p) => ({ x: p.x / CM_TO_UNITS, y: p.y / CM_TO_UNITS }));
          if (polygon.length > 2 && pointInPolygon(point, polygon)) return solvedModule.id;
        }
        const centerline = solvedModule.centerline.map((p) => ({ x: p.x / CM_TO_UNITS, y: p.y / CM_TO_UNITS }));
        if (tolerance > 0 && distanceToPolyline(point, centerline) <= tolerance) return solvedModule.id;
      }
      return null;
    };
    for (let x = -40; x <= 340; x += 11) {
      for (let y = -40; y <= 160; y += 9) {
        const point = { x, y };
        expect(pickVisualPiece(layout, point, 4), `${x},${y}`).toBe(bruteForce(point, 4));
      }
    }
  });
});
