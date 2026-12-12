import { describe, expect, it } from "vitest";
import { angleDelta, stepFollowCameraYaw } from "./camera-follow";

describe("follow camera heading", () => {
  it("takes the shortest path across the -PI/+PI seam", () => {
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 6);
    const state = { yaw: Math.PI - 0.1, ready: true };
    const yaw = stepFollowCameraYaw(state, { yaw: -Math.PI + 0.1 }, 1 / 60);
    const moved = angleDelta(Math.PI - 0.1, yaw);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.2);
  });

  it("does not mistake an ordinary steer correction for a teleport", () => {
    const state = { yaw: 0, ready: true };
    let maxStep = 0;
    for (let frame = 0; frame < 120; frame++) {
      const before = state.yaw;
      stepFollowCameraYaw(state, { yaw: Math.sin(frame / 8) * 0.45 }, 1 / 60);
      maxStep = Math.max(maxStep, Math.abs(angleDelta(before, state.yaw)));
    }
    expect(maxStep).toBeLessThan(0.03);
  });

  it("snaps to a genuine reset heading", () => {
    const state = { yaw: 0.3, ready: true };
    expect(stepFollowCameraYaw(state, { yaw: -2.2 }, 1 / 60)).toBeCloseTo(-2.2, 6);
  });

  it("keeps the same response when the frame rate changes", () => {
    const one = { yaw: 0, ready: true };
    const many = { yaw: 0, ready: true };
    stepFollowCameraYaw(one, { yaw: 1 }, 0.1);
    for (let index = 0; index < 10; index++) stepFollowCameraYaw(many, { yaw: 1 }, 0.01);
    expect(one.yaw).toBeCloseTo(many.yaw, 6);
  });
});
