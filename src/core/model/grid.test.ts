import { describe, expect, it } from "vitest";
import { GRID_STEPS, normalizeGridStep } from "./grid";

describe("grid steps", () => {
  it("预设值原样返回", () => {
    for (const step of GRID_STEPS) expect(normalizeGridStep(step)).toBe(step);
  });

  it("非预设与非法值回退到默认 10cm", () => {
    for (const step of [0, 7, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(normalizeGridStep(step)).toBe(10);
    }
  });
});
