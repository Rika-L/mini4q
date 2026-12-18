import { describe, expect, it } from "vitest";
import type { HeightSpec } from "@/core/model/types";
import { fallbackProfileHeight, fallbackProfilePoints } from "./piece-glyph-utils";

describe("fallbackProfileHeight 容忍损坏高度定义", () => {
  it("空值或原始值按地面处理而不是抛 TypeError", () => {
    for (const damaged of [null, undefined, 42, "flat", true]) {
      expect(() => fallbackProfileHeight(damaged as never, 0.5)).not.toThrow();
      expect(fallbackProfileHeight(damaged as never, 0.5)).toBe(0);
    }
  });

  it("缩略图折线在损坏高度定义下全部有限", () => {
    for (const damaged of [null, undefined, 42, "flat"]) {
      const points = fallbackProfilePoints(damaged as never, 8).split(" ");
      expect(points).toHaveLength(9);
      expect(points.every((point) => point.split(",").every((coordinate) => Number.isFinite(Number(coordinate))))).toBe(true);
    }
  });

  it("合法高度定义仍按原口径采样", () => {
    const height: HeightSpec = { kind: "slope", rise: 100 };
    expect(fallbackProfileHeight(height, 1)).toBeCloseTo(0.6);
  });
});
