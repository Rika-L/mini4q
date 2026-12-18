import { describe, expect, it } from "vitest";
import { stepFollowCameraYaw } from "./camera-follow";

function hostileOptions(property: string): Record<string, unknown> {
  return new Proxy({}, {
    get(_target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return undefined;
    },
  });
}

describe("S1239 camera follow malformed options", () => {
  it("tolerates throwing getters on every option field", () => {
    for (const property of ["teleportThreshold", "yawTimeConstant", "maxYawRate", "ignoreSpeedLag"]) {
      const state = { yaw: 0, ready: true };
      let yaw: number | undefined;
      expect(() => { yaw = stepFollowCameraYaw(state, { yaw: 0.5, speed: 3 }, 0.016, hostileOptions(property) as never); }).not.toThrow();
      expect(Number.isFinite(yaw!)).toBe(true);
    }
  });

  it("tolerates a throwing speed getter on the sample", () => {
    const state = { yaw: 0, ready: true };
    const sample = new Proxy({ yaw: 0.5 }, {
      get(target, key) { if (key === "speed") throw new Error("bad speed"); return target[key as keyof typeof target]; },
    });
    let yaw: number | undefined;
    expect(() => { yaw = stepFollowCameraYaw(state, sample as never, 0.016); }).not.toThrow();
    expect(Number.isFinite(yaw!)).toBe(true);
  });

  it("still applies valid options and speed lag", () => {
    const withLag = { yaw: 0, ready: true };
    stepFollowCameraYaw(withLag, { yaw: 1, speed: 10 }, 0.016, { yawTimeConstant: 0.25 });
    const noLag = { yaw: 0, ready: true };
    stepFollowCameraYaw(noLag, { yaw: 1, speed: 10 }, 0.016, { yawTimeConstant: 0.25, ignoreSpeedLag: true });
    expect(Math.abs(noLag.yaw)).toBeGreaterThan(Math.abs(withLag.yaw));
  });
});
