import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import { getPlanLayout } from "./jiangmen-2d";
import { pickVisualPiece } from "./visual-pick";

describe("visual-pick 非有限边界顶点", () => {
  it("单个 NaN 边界顶点不会让可见模块无法命中", () => {
    const piece = createPiece("straight-full");
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    const module = getPlanLayout(layout).modules[0]!;
    expect(module.boundaries.length).toBeGreaterThanOrEqual(2);
    const first = module.boundaries[0]!;
    const second = module.boundaries[1]!;
    expect(first.length).toBeGreaterThan(1);
    const innerPoint = first[1]!;
    const world = { x: innerPoint.x / CM_TO_UNITS, y: innerPoint.y / CM_TO_UNITS };

    // 把相邻边界的起点污染成 NaN；这个点原本落在命中多边形内部，
    // 若不过滤坏顶点，整条多边形都会被 pointInPolygon 拒绝。
    second[0] = { x: Number.NaN, y: Number.NaN };

    expect(pickVisualPiece(layout, world, 0)).toBe(piece.uid);
  });
});
