import { describe, expect, it } from "vitest";
import { clampActiveIndex } from "./command-palette-utils";

describe("clampActiveIndex", () => {
  it("范围内保持不变", () => {
    expect(clampActiveIndex(0, 5)).toBe(0);
    expect(clampActiveIndex(3, 5)).toBe(3);
    expect(clampActiveIndex(4, 5)).toBe(4);
  });

  it("越界时钳制到末项或 0", () => {
    expect(clampActiveIndex(9, 5)).toBe(4);
    expect(clampActiveIndex(-1, 5)).toBe(0);
    expect(clampActiveIndex(3, 0)).toBe(0);
  });
});
