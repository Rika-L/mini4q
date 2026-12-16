import { describe, expect, it } from "vitest";
import { stepFollowCameraYaw } from "./camera-follow";

describe("S1184 follow camera malformed yaw", () => {
  it("keeps yaw finite and target-directed when state or sample yaw is non-finite", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const state = { yaw: bad, ready: true };
      const yaw = stepFollowCameraYaw(state, { yaw: 0.5 }, 1 / 60);
      expect(Number.isFinite(yaw)).toBe(true);
      expect(yaw).toBeGreaterThan(0);
      expect(yaw).toBeLessThan(0.5);
      expect(Number.isFinite(state.yaw)).toBe(true);
      expect(state.yaw).toBe(yaw);

      const sampleState = { yaw: 0.25, ready: true };
      const sampleYaw = stepFollowCameraYaw(sampleState, { yaw: bad }, 1 / 60);
      expect(sampleYaw).toBeCloseTo(0.25, 6);
      expect(Number.isFinite(sampleState.yaw)).toBe(true);

      const teleportState = { yaw: bad, ready: false };
      expect(stepFollowCameraYaw(teleportState, { yaw: 0.5 }, 1 / 60)).toBeCloseTo(0.5, 6);
      expect(Number.isFinite(teleportState.yaw)).toBe(true);
    }
  });
});
