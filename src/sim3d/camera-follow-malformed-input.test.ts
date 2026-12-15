import { describe, expect, it } from "vitest";
import { stepFollowCameraYaw, type FollowCameraState } from "./camera-follow";

describe("stepFollowCameraYaw malformed inputs", () => {
  it("returns a safe yaw without throwing for a non-object state", () => {
    for (const bad of [null, undefined, 42, "state"]) {
      expect(() => stepFollowCameraYaw(bad as never, { yaw: 0.5 }, 0.016)).not.toThrow();
      const yaw = stepFollowCameraYaw(bad as never, { yaw: 0.5 }, 0.016);
      expect(Number.isFinite(yaw)).toBe(true);
    }
  });

  it("keeps the current heading without throwing for a non-object sample", () => {
    for (const bad of [null, undefined, 42, "sample"]) {
      const state: FollowCameraState = { yaw: 0.5, ready: true };
      expect(() => stepFollowCameraYaw(state, bad as never, 0.016)).not.toThrow();
      const yaw = stepFollowCameraYaw(state, bad as never, 0.016);
      expect(Number.isFinite(yaw)).toBe(true);
      expect(yaw).toBeCloseTo(0.5, 6);
      expect(state.yaw).toBeCloseTo(0.5, 6);
    }
  });

  it("still follows a valid sample", () => {
    const state: FollowCameraState = { yaw: 0, ready: false };
    const yaw = stepFollowCameraYaw(state, { yaw: 1 }, 0.016);
    expect(yaw).toBeCloseTo(1, 6);
    expect(state.ready).toBe(true);
  });
});
