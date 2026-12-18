import { describe, expect, it } from "vitest";
import { splitLaneSurfaces } from "./sample";

const point = (x: number, y: number) => ({ x, y, z: 0, roll: 0, heading: 0, t: 0 });

describe("S1250 车道拆分容忍损坏采样项", () => {
  it("边线数组中混入 null/原始值时按无车道面降级而不抛 TypeError", () => {
    const cases = [
      { left: [null, point(0, 1)], right: [point(0, -1), point(1, -1)] },
      { left: [point(0, 1), point(1, 1)], right: [42 as never, point(1, -1)] },
      { left: [point(0, 1), "bad" as never], right: [point(0, -1), point(1, -1)] },
    ];
    for (const edges of cases) {
      const samples = { centerline: [point(0, 0), point(1, 0)], ...edges } as never;
      expect(() => splitLaneSurfaces(samples, 59)).not.toThrow();
      expect(splitLaneSurfaces(samples, 59)).toEqual([]);
    }
  });

  it("合法采样仍生成五条车道面", () => {
    const samples = {
      centerline: [point(0, 0), point(1, 0)],
      left: [point(0, 1), point(1, 1)],
      right: [point(0, -1), point(1, -1)],
    } as never;
    expect(splitLaneSurfaces(samples, 59)).toHaveLength(5);
  });
});
