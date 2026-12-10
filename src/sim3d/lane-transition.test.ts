import { describe, expect, it } from "vitest";
import { laneTransition, setCurrentLane, currentLane } from "./path-cache";

describe("换道过渡状态", () => {
  it("切换车道时记录 from/to 并启动过渡", () => {
    laneTransition.active = false;
    setCurrentLane(4);
    expect(currentLane()).toBe(4);
    expect(laneTransition.active).toBe(true);
    expect(laneTransition.to).toBe(4);
    expect(laneTransition.t).toBe(0);
  });

  it("车道号被限制在 0～4", () => {
    setCurrentLane(99);
    expect(currentLane()).toBe(4);
    setCurrentLane(-5);
    expect(currentLane()).toBe(0);
  });
});
