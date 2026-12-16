import { describe, expect, it } from "vitest";
import { fitProjection } from "./isometric";

describe("S1085 fitProjection inverted bounds", () => {
  it("ignores inverted bounds instead of producing an unusable scale", () => {
    const points = [{ x: 0, y: 0 }, { x: 10, y: 20 }];
    const expected = fitProjection(points, 110, 140, 5);
    const inverted = fitProjection(points, 110, 140, 5, { minX: 10, maxX: 0, minY: 20, maxY: 0 });
    expect(inverted).toEqual(expected);
  });
});
