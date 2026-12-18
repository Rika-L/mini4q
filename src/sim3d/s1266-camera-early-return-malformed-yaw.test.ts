import { describe, expect, it } from "vitest";
import { stepFollowCameraYaw } from "./camera-follow";

function hostileState(): { yaw: number; ready: boolean } {
  return new Proxy({ yaw: 1, ready: true }, {
    get(target, key) {
      if (key === "yaw") throw new Error("bad yaw");
      return (target as Record<string, unknown>)[key as string];
    },
  });
}

describe("S1266 camera early-return malformed yaw", () => {
  it("returns a finite yaw for a non-finite delta", () => {
    let yaw: number | undefined;
    expect(() => { yaw = stepFollowCameraYaw(hostileState() as never, { yaw: 0.5 }, Number.NaN); }).not.toThrow();
    expect(Number.isFinite(yaw!)).toBe(true);
  });

  it("returns a finite yaw for a malformed sample", () => {
    for (const bad of [null, 42, "sample"]) {
      let yaw: number | undefined;
      expect(() => { yaw = stepFollowCameraYaw(hostileState() as never, bad as never, 0.016); }).not.toThrow();
      expect(Number.isFinite(yaw!)).toBe(true);
    }
  });

  it("still follows a valid sample", () => {
    const state = { yaw: 0, ready: false };
    expect(stepFollowCameraYaw(state, { yaw: 1 }, 0.016)).toBeCloseTo(1, 6);
  });
});
