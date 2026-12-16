import { describe, expect, it } from "vitest";
import { tickPosition } from "./height-legend-position";

describe("height legend tick positioning", () => {
  it("keeps the ground tick inside the gauge", () => {
    expect(tickPosition(0)).toEqual({ bottom: 0, alignment: "start", transform: "none" });
  });

  it("centers interior ticks on their height position", () => {
    const position = tickPosition(300);
    expect(position.bottom).toBeCloseTo(300 / 900 * 100, 10);
    expect(position.alignment).toBe("center");
    expect(position.transform).toBe("translateY(-50%)");
  });

  it("keeps the cap tick inside the top of the gauge", () => {
    expect(tickPosition(900)).toEqual({ bottom: 100, alignment: "end", transform: "translateY(-100%)" });
  });

  it("clamps invalid and out-of-range heights", () => {
    for (const value of [Number.NaN, -100, 300, 1200]) {
      const position = tickPosition(value, 0);
      expect(position).toEqual({ bottom: 0, alignment: "start", transform: "none" });
    }
    expect(tickPosition(Number.NaN).bottom).toBe(0);
    expect(tickPosition(-100).bottom).toBe(0);
    expect(tickPosition(1200).bottom).toBe(100);
  });
});
