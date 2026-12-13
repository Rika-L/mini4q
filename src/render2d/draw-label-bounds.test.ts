import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildLayout } from "@/core/geom";
import { worldToScreen, type Camera } from "./camera";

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
});
