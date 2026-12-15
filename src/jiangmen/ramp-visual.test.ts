import { describe, expect, it } from "vitest";
import { rampVisualFor } from "./ramp-visual";
import type { KLSurfaceShape } from "./types";

const shapeWithLanes = (laneCount: number, key?: string, originZ = 0): KLSurfaceShape => ({
  key,
  originZ,
  lanes: Array.from({ length: laneCount }, () => ({ left: [], right: [] })),
});

describe("跳台可视化规则（数据驱动）", () => {
  it("仅对跳台类 shape 生效，普通零件返回 null", () => {
    expect(rampVisualFor(undefined, 0)).toBeNull();
    expect(rampVisualFor(shapeWithLanes(7, "overpass-changer"), 0)).toBeNull();
    expect(rampVisualFor(shapeWithLanes(7), 0)).toBeNull();
    expect(rampVisualFor(shapeWithLanes(5, "musasabi-changer"), 0)).not.toBeNull();
  });

  it("派生额外跳台车道下标与断口两端垂直切面", () => {
    const ramp = rampVisualFor(shapeWithLanes(7, "musasabi-changer"), 0)!;
    expect(ramp.laneIndices).toEqual([5, 6]);
    expect(ramp.caps).toEqual([
      { laneIndex: 5, index: -1, port: "outlet" },
      { laneIndex: 6, index: 0, port: "inlet" },
    ]);
  });

  it("落地 z 与场景地面基准一致：受 inlet.z 与 originZ 影响", () => {
    const ramp = rampVisualFor(shapeWithLanes(7, "musasabi-changer", 20), 60)!;
    // groundZ = inletZ - 0.12*originZ - 0.6 = 60 - 2.4 - 0.6 = 57
    expect(ramp.groundZ).toBeCloseTo(57, 6);
  });

  it("车道数不足时不产生跳台配置", () => {
    const ramp = rampVisualFor(shapeWithLanes(5, "musasabi-changer"), 0)!;
    expect(ramp.laneIndices).toEqual([]);
    expect(ramp.caps).toEqual([]);
  });
});
