import { describe, expect, it } from "vitest";
import { angleDelta } from "./angle";

const TWO_PI = Math.PI * 2;

describe("角度差", () => {
  it("返回最短有向差值", () => {
    expect(angleDelta(0, 1)).toBeCloseTo(1);
    expect(angleDelta(1, 0)).toBeCloseTo(-1);
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
  });

  it("跨多个整圈仍取最短路径", () => {
    expect(angleDelta(0, TWO_PI + 0.5)).toBeCloseTo(0.5);
    expect(angleDelta(0, -TWO_PI * 3 - 0.5)).toBeCloseTo(-0.5);
  });

  it("非有限输入回退为 0", () => {
    expect(angleDelta(Number.NaN, 1)).toBe(0);
    expect(angleDelta(0, Number.POSITIVE_INFINITY)).toBe(0);
    expect(angleDelta(Number.NEGATIVE_INFINITY, 1)).toBe(0);
  });
});
