import { describe, expect, it } from "vitest";
import { startPoseForLane, startPoseFromScene, VehicleSimulation } from "./vehicle";

describe("start pose malformed scene", () => {
  it("returns no spawn pose without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => startPoseForLane(bad as never, 2)).not.toThrow();
      expect(startPoseForLane(bad as never, 2)).toBeNull();
      expect(() => startPoseFromScene(bad as never)).not.toThrow();
      expect(startPoseFromScene(bad as never)).toBeNull();
    }
  });

  it("constructs a simulation with its default spawn for a malformed scene", () => {
    expect(() => new VehicleSimulation(null as never)).not.toThrow();
  });
});
