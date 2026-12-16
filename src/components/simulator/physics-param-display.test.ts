import { describe, expect, it } from "vitest";
import { formatPhysicsParam } from "./physics-param-display";

describe("formatPhysicsParam", () => {
  it("按调参滑块的固定小数位显示有限数值", () => {
    expect(formatPhysicsParam(123.456, 1)).toBe("123.5");
    expect(formatPhysicsParam(123.456, 2)).toBe("123.46");
  });

  it("损坏或非有限调参不抛错，也不显示 NaN/Infinity", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatPhysicsParam(value, 1)).toBe("0.0");
    }
    for (const value of [null, undefined, "1", {}, true]) {
      expect(formatPhysicsParam(value as never, 1)).toBe("0.0");
    }
  });

  it("非法小数位回退到一位，不让调参面板抛出 RangeError", () => {
    for (const digits of [Number.NaN, -1, 101, 1.5]) {
      expect(formatPhysicsParam(12.34, digits)).toBe("12.3");
    }
  });

  it("极大有限调参保持定点格式，不输出科学计数法", () => {
    expect(formatPhysicsParam(Number.MAX_VALUE, 1)).not.toMatch(/e[+-]/i);
  });
});
