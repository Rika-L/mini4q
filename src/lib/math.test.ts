import { describe, expect, it } from "vitest";
import { clamp, clamp01 } from "./math";

describe("数值工具", () => {
  it("clamp 钳制到指定区间", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(4, 0, 10)).toBe(4);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it("clamp01 钳制到 0～1", () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(2)).toBe(1);
  });
});
