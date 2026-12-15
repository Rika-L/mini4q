import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildLayout } from "@/core/geom";
import { worldToScreen, type Camera } from "./camera";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import { getPlanLayout, getPlanPieceGeometry } from "./jiangmen-2d";

/**
 * 标签避让使用模块包围盒。相机只有平移和缩放，
 * 因此世界包围盒的两个对角点映射结果应等于逐点投影的 min/max。
 */
describe("2D 标签障碍物包围盒", () => {
  it("世界包围盒映射与逐点屏幕投影一致", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const size = { width: 1000, height: 700 };
    for (const camera of [
      { scale: 1.3, x: -40, y: 25 },
      { scale: 0.2, x: 120, y: -80 },
      { scale: 8, x: 5, y: 5 },
    ] satisfies Camera[]) {
      for (const piece of layout.pieces) {
        const perPoint = piece.samples.outline.reduce(
          (acc, point) => {
            const screen = worldToScreen(camera, point, size);
            return {
              minX: Math.min(acc.minX, screen.x),
              maxX: Math.max(acc.maxX, screen.x),
              minY: Math.min(acc.minY, screen.y),
              maxY: Math.max(acc.maxY, screen.y),
            };
          },
          { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
        );
        const topLeft = worldToScreen(camera, { x: piece.bounds.minX, y: piece.bounds.minY }, size);
        const bottomRight = worldToScreen(camera, { x: piece.bounds.maxX, y: piece.bounds.maxY }, size);
        expect(topLeft.x).toBeCloseTo(perPoint.minX, 6);
        expect(topLeft.y).toBeCloseTo(perPoint.minY, 6);
        expect(bottomRight.x).toBeCloseTo(perPoint.maxX, 6);
        expect(bottomRight.y).toBeCloseTo(perPoint.maxY, 6);
      }
    }
  });

  it("难点标注锚点与 plan footprint 绘制几何一致", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const geometry = getPlanPieceGeometry(layout);
    const rainbow = layout.pieces.find((piece) => piece.def?.id === "rainbow-changer");
    expect(rainbow).toBeDefined();

    const planned = geometry.get(rainbow!.piece.uid);
    expect(planned).toBeDefined();
    const coreCenter = rainbow!.samples.centerline[Math.floor(rainbow!.samples.centerline.length / 2)]!;
    expect(Math.abs(planned!.center.y - coreCenter.y)).toBeGreaterThan(20);

    const module = getPlanLayout(layout).modules.find((candidate) => candidate.id === rainbow!.piece.uid);
    expect(module).toBeDefined();
    const planCenter = module!.centerline[Math.floor(module!.centerline.length / 2)]!;
    expect(planned!.center.x).toBeCloseTo(planCenter.x / CM_TO_UNITS, 6);
    expect(planned!.center.y).toBeCloseTo(planCenter.y / CM_TO_UNITS, 6);
  });
});
