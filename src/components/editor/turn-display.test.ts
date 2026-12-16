import { describe, expect, it } from "vitest";
import { formatTurnAngle } from "./turn-display";

describe("formatTurnAngle", () => {
  it("按 store 归一化后的角度显示入口转角", () => {
    expect(formatTurnAngle(15)).toBe(15);
    expect(formatTurnAngle(-15)).toBe(-15);
    expect(formatTurnAngle(360)).toBe(0);
    expect(formatTurnAngle(-360)).toBe(0);
  });

  it("损坏的转角按 0 处理，不渲染 NaN/Infinity 文本", () => {
    for (const turn of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatTurnAngle(turn)).toBe(0);
    }
  });
});
