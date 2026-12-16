import { describe, expect, it } from "vitest";
import { fitProjection } from "./isometric";

describe("S1187 fit projection extreme bounds", () => {
  it("keeps the fit finite when finite bounds overflow on subtraction", () => {
    const extreme = {
      minX: -Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minY: -Number.MAX_VALUE,
      maxY: Number.MAX_VALUE,
    };
    const fit = fitProjection(
      [{ x: -1, y: -1 }, { x: 1, y: 1 }],
      200,
      100,
      5,
      extreme,
    );
    expect(Number.isFinite(fit.scale)).toBe(true);
    expect(fit.scale).toBeGreaterThan(0);
    expect(Number.isFinite(fit.offsetX)).toBe(true);
    expect(Number.isFinite(fit.offsetY)).toBe(true);
  });

  it("keeps the existing fit for ordinary bounds", () => {
    const fit = fitProjection([], 110, 140, 5, { minX: 0, maxX: 10, minY: 0, maxY: 20 });
    expect(fit.scale).toBeCloseTo(6.5);
    expect(fit.offsetX).toBeCloseTo(22.5);
    expect(fit.offsetY).toBeCloseTo(5);
  });
});
