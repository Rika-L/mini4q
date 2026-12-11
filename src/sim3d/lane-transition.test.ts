import { describe, expect, it } from "vitest";
import { laneTransition, setCurrentLane, currentLane } from "./path-cache";

describe("车道索引与过渡状态", () => {
  it("车道号被限制在 0～4", () => {
    setCurrentLane(99);
    expect(currentLane()).toBe(4);
    setCurrentLane(-5);
    expect(currentLane()).toBe(0);
    setCurrentLane(2);
    expect(currentLane()).toBe(2);
  });

  it("过渡状态结构完整（from/to/t/duration）", () => {
    laneTransition.active = true;
    laneTransition.from = 1;
    laneTransition.to = 3;
    laneTransition.t = 0.5;
    expect(laneTransition.duration).toBeGreaterThan(0);
    expect(laneTransition.to).toBe(3);
    laneTransition.active = false;
    laneTransition.t = 0;
  });
});
