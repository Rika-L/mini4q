import { describe, expect, it } from "vitest";
import { cycleValue } from "./cycle-value";

const filters = ["all", "error", "warning"] as const;

describe("cycleValue", () => {
  it("按方向循环并在两端回绕", () => {
    expect(cycleValue(filters, "all", 1)).toBe("error");
    expect(cycleValue(filters, "warning", 1)).toBe("all");
    expect(cycleValue(filters, "all", -1)).toBe("warning");
    expect(cycleValue(filters, "error", -1)).toBe("all");
  });

  it("未知当前值从首项出发再按方向移动", () => {
    expect(cycleValue(filters, "stale", 1, "start")).toBe("error");
    expect(cycleValue(filters, "stale", -1, "start")).toBe("warning");
    expect(cycleValue(filters, undefined, 1, "start")).toBe("error");
  });

  it("支持数字倍率列表，未知值默认向前到首项", () => {
    const rates = [0.5, 1, 2] as const;
    expect(cycleValue(rates, 2)).toBe(0.5);
    expect(cycleValue(rates, 999)).toBe(0.5);
  });

  it("returns a stable fallback when the option list is empty", () => {
    for (const empty of [[], null, undefined, 42] as never[]) {
      expect(cycleValue(empty, "all", 1)).toBeUndefined();
      expect(cycleValue(empty, "all", -1)).toBeUndefined();
    }
  });
});
