import { describe, expect, it } from "vitest";
import { entryZFromExit } from "./sample";
import type { HeightSpec } from "../model/types";

const huge = Number.MAX_VALUE;
const slope: HeightSpec = { kind: "slope", rise: 100 };

describe("S1231 出口反推入口高度钳制极端值", () => {
  it("极大正出口高度反推入口不溢出为 Infinity", () => {
    expect(entryZFromExit(slope, huge)).toBe(huge);
    expect(Number.isFinite(entryZFromExit(slope, huge))).toBe(true);
  });

  it("极大负出口高度反推入口不溢出为 -Infinity", () => {
    expect(entryZFromExit(slope, -huge)).toBe(-huge);
    expect(Number.isFinite(entryZFromExit(slope, -huge))).toBe(true);
  });

  it("反接方向极大出口高度相加不溢出", () => {
    expect(entryZFromExit(slope, huge, true)).toBe(huge);
    expect(Number.isFinite(entryZFromExit(slope, huge, true))).toBe(true);
  });

  it("非有限出口高度降级为有限值", () => {
    expect(entryZFromExit(slope, Number.POSITIVE_INFINITY)).toBe(huge);
    expect(entryZFromExit(slope, Number.NEGATIVE_INFINITY)).toBe(-huge);
    expect(entryZFromExit(slope, Number.NaN)).toBe(0);
  });

  it("普通有限高度反推结果保持原值", () => {
    expect(entryZFromExit({ kind: "slope", rise: 100 }, 100)).toBe(0);
    expect(entryZFromExit({ kind: "slope", rise: 100 }, 100, true)).toBe(200);
  });
});
