import { describe, expect, it } from "vitest";
import crossoverVisualUntyped from "./crossover-visual";

const crossoverVisual = crossoverVisualUntyped as {
  crossoverLanePaths: (count: number) => unknown[];
  crossoverSurfaces: (count: number) => unknown[];
};

describe("crossover-visual 模块包装", () => {
  it("导入时不遮蔽 webpack 的 module 参数，且导出 API 可用", () => {
    expect(typeof crossoverVisual.crossoverLanePaths).toBe("function");
    expect(crossoverVisual.crossoverLanePaths(3)).toHaveLength(3);
    expect(crossoverVisual.crossoverSurfaces(5)).toHaveLength(2);
  });

  it("损坏的车道宽度与间距按默认值处理，不产生 NaN 坐标", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as const) {
      const lanePaths = crossoverVisual.crossoverLanePaths as (count: number, width: number, spacing: number) => Array<Array<{ x: number; y: number }>>;
      const laneSurfaces = crossoverVisual.crossoverSurfaces as (count: number, width: number, spacing: number) => Array<{ outline: Array<{ x: number; y: number }> }>;
      for (const paths of [lanePaths(3, bad, 14), lanePaths(3, 160, bad)]) {
        for (const path of paths) {
          for (const point of path) {
            expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
          }
        }
      }
      for (const surface of laneSurfaces(3, bad, 14)) {
        for (const point of surface.outline) {
          expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
        }
      }
    }
  });
});
