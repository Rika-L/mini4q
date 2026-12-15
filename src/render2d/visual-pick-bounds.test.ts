import { describe, expect, it, vi } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout, CM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import type { KLLayout } from "@/jiangmen/types";
import { pickVisualPiece } from "./visual-pick";

let solvedLayout: KLLayout | undefined;
vi.mock("./jiangmen-2d", () => ({
  getPlanLayout: () => solvedLayout,
}));

/**
 * 命中预筛选依赖每块模块的包围盒：若求解结果中混入一个 NaN 坐标，
 * 朴素 Math.min/Math.max 会把整块包围盒折叠成 (0,0)，使可见模块完全点不到。
 * 这里通过 mock 求解器注入脏点，验证包围盒仍覆盖所有有限可见几何。
 */
describe("visual-pick 包围盒防御非有限几何", () => {
  it("单个 NaN 坐标不会让整块模块的包围盒塌缩，仍可命中可见轨道", () => {
    const piece = createPiece("straight-full");
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    const solved = buildTrackLayout(layout, PLAN_CATALOG);

    // 取求解后某块模块中心线上的一点作为“可见点”，再把相邻点改成 NaN。
    const module = solved.modules[0]!;
    expect(module.centerline.length).toBeGreaterThan(2);
    const visibleIndex = Math.floor(module.centerline.length / 2);
    const visible = module.centerline[visibleIndex]!;
    module.centerline[visibleIndex + 1] = { x: Number.NaN, y: Number.NaN };

    solvedLayout = solved;
    const world = { x: visible.x / CM_TO_UNITS, y: visible.y / CM_TO_UNITS };
    expect(pickVisualPiece(layout, world, 0)).toBe(piece.uid);
  });
});
