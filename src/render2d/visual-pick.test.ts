import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import { pickVisualPiece } from "./visual-pick";

/**
 * 2D 画布命中最小的回归：画布用江门标准足迹绘制，命中检测必须与之同源。
 * 彩虹换道器曾因内核轮廓只到 x=90cm、绘制拱形到 x=150cm，导致右半边点不到。
 */
describe("visual-pick", () => {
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

  it("repeated picks on the same layout stay stable", () => {
    const layout = buildLayout({ ...createTrack(), pieces: [createPiece("rainbow-changer")] });
    // 命中几何按 layout 缓存；重复拾取必须给出与首次一致的结果。
    const point = { x: 136, y: 35 };
    const first = pickVisualPiece(layout, point);
    expect(first).not.toBeNull();
    for (let i = 0; i < 5; i++) expect(pickVisualPiece(layout, point)).toBe(first);
  });
});
