import { describe, expect, it } from "vitest";
import { getCatalog } from ".";
import { footprints, getFootprint } from "./footprints";

describe("自有足迹数据", () => {
  it("覆盖全部五轨零件", () => {
    for (const def of getCatalog(5)) {
      const footprint = getFootprint(def.id);
      expect(footprint, def.id).toBeDefined();
      expect(footprint!.lanes, def.id).toHaveLength(5);
    }
    expect(Object.keys(footprints)).toHaveLength(47);
  });

  it("每条车道都是闭合多边形所需的点列", () => {
    for (const footprint of Object.values(footprints)) {
      for (const lane of footprint.lanes) {
        expect(lane.left.length).toBeGreaterThan(1);
        expect(lane.right.length).toBeGreaterThan(1);
        expect(lane.left[0]).toHaveLength(3);
      }
    }
  });

  it("原型链上的键不会被误当作零件足迹", () => {
    for (const key of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(getFootprint(key)).toBeUndefined();
    }
  });
});
