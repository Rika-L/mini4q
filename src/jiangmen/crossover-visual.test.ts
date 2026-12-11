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
});
