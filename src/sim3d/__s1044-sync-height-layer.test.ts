import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";

describe("corridor syncHeight layer disambiguation", () => {
  it("在游标窗口外也能跟随车辆所在的高层路点", () => {
    const guide = CorridorGuide.build({ faces: [] } as never);
    guide.waypoints.length = 0;
    // The guide first walks the lower deck (x = 0..20), then climbs to the
    // upper deck at x = 20.05. The car is already on the upper deck at the
    // transition while the steering cursor still points at the lower deck.
    for (let index = 0; index <= 40; index++) {
      guide.waypoints.push({ x: index * 0.5, y: 0, z: 0 });
    }
    for (let index = 0; index < 10; index++) {
      guide.waypoints.push({ x: 20.05 + index * 0.5, y: 0.65, z: 0 });
    }

    const upperCar = { x: 20.05, y: 0.65, z: 0 };
    guide.syncHeight(upperCar);
    expect(guide.targetY).toBeCloseTo(0.65, 6);
  });
});
