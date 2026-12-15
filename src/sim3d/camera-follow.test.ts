import { describe, expect, it } from "vitest";
import { angleDelta, cachedOnboardCameraOptions, cachedTeleportFollowCameraOptions, followCameraOptions, followPositionTimeConstant, onboardCameraOptions, smoothFactor, stepFollowCameraYaw } from "./camera-follow";

describe("cached camera options", () => {
  it("angleDelta 对非有限角度回退为 0", () => {
    expect(angleDelta(Number.NaN, 1)).toBe(0);
    expect(angleDelta(0, Number.POSITIVE_INFINITY)).toBe(0);
    expect(angleDelta(Number.NEGATIVE_INFINITY, 1)).toBe(0);
  });

  it("stepFollowCameraYaw 对非法帧间隔保持朝向不变", () => {
    const state = { yaw: 0.5, ready: true };
    for (const delta of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(stepFollowCameraYaw(state, { yaw: 1.2 }, delta)).toBeCloseTo(0.5, 6);
      expect(state.yaw).toBeCloseTo(0.5, 6);
    }
  });

  it("stepFollowCameraYaw 对损坏的调参容器回退默认值，不抛错", () => {
    const expected = stepFollowCameraYaw({ yaw: 0, ready: true }, { yaw: 0.5 }, 1 / 60, {});
    for (const bad of [null, undefined, 42, "bad"]) {
      const state = { yaw: 0, ready: true };
      expect(() => stepFollowCameraYaw(state, { yaw: 0.5 }, 1 / 60, bad as never)).not.toThrow();
      expect(stepFollowCameraYaw({ yaw: 0, ready: true }, { yaw: 0.5 }, 1 / 60, bad as never)).toBeCloseTo(expected, 6);
    }
  });

  it("smoothFactor 对非有限时间常数返回 1（立即跟随）", () => {
    for (const tc of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(smoothFactor(1 / 60, tc)).toBe(1);
    }
    expect(smoothFactor(1 / 60, 0)).toBe(1);
  });

  it("smoothFactor 对非有限帧间隔返回 0（本帧不推进）", () => {
    for (const delta of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(smoothFactor(delta, 0.25)).toBe(0);
    }
  });

  it("returns the same object for repeated rate and realigning pairs", () => {
    for (const rate of [0.5, 1, 2]) {
      for (const realigning of [false, true]) {
        expect(cachedOnboardCameraOptions(rate, realigning)).toBe(cachedOnboardCameraOptions(rate, realigning));
        expect(cachedTeleportFollowCameraOptions(rate, realigning)).toBe(cachedTeleportFollowCameraOptions(rate, realigning));
      }
    }
  });

  it("normalizes invalid rates to the same cache entry as 1x", () => {
    expect(cachedOnboardCameraOptions(Number.NaN, false)).toBe(cachedOnboardCameraOptions(1, false));
    expect(cachedTeleportFollowCameraOptions(0, true)).toBe(cachedTeleportFollowCameraOptions(1, true));
  });

  it("keeps realigning variants separate", () => {
    expect(cachedOnboardCameraOptions(1, false)).not.toBe(cachedOnboardCameraOptions(1, true));
    expect(cachedTeleportFollowCameraOptions(1, false)).not.toBe(cachedTeleportFollowCameraOptions(1, true));
  });

  it("0.5× 正校准不与 1× 非校准串用同一份调参", () => {
    // 旧编码 rate*2+flag 让这两组 key 都等于 2，导致 0.5× 校准拿到 1× 常态的 yaw 时间常数。
    const slowRealign = cachedOnboardCameraOptions(0.5, true);
    const normalCruise = cachedOnboardCameraOptions(1, false);
    expect(slowRealign).not.toBe(normalCruise);
    expect(slowRealign.yawTimeConstant).toBeCloseTo(0.04, 6);
    expect(normalCruise.yawTimeConstant).toBeCloseTo(0.02, 6);

    const teleportSlow = cachedTeleportFollowCameraOptions(0.5, true);
    const teleportNormal = cachedTeleportFollowCameraOptions(1, false);
    expect(teleportSlow).not.toBe(teleportNormal);
    expect(teleportSlow.yawTimeConstant).toBeCloseTo(followCameraOptions(0.5, true).yawTimeConstant!, 6);
    expect(teleportNormal.yawTimeConstant).toBeCloseTo(followCameraOptions(1, false).yawTimeConstant!, 6);
  });
});

describe("onboard camera options", () => {
  it("scales response with playback rate", () => {
    expect(onboardCameraOptions(0.5, false)).toEqual({
      yawTimeConstant: 0.04,
      teleportThreshold: Math.PI,
      maxYawRate: 2.5,
      ignoreSpeedLag: true,
    });
    expect(onboardCameraOptions(2, false)).toEqual({
      yawTimeConstant: 0.01,
      teleportThreshold: Math.PI,
      maxYawRate: 10,
      ignoreSpeedLag: true,
    });
  });

  it("keeps a fixed gentle cap during lane/reset realigning", () => {
    expect(onboardCameraOptions(2, true).maxYawRate).toBe(5);
    expect(onboardCameraOptions(0.5, true).maxYawRate).toBe(5);
    expect(onboardCameraOptions(2, true).yawTimeConstant).toBeCloseTo(0.01, 6);
  });

  it("falls back to 1x for invalid rates", () => {
    const expected = onboardCameraOptions(1, false);
    expect(onboardCameraOptions(0, false)).toEqual(expected);
    expect(onboardCameraOptions(-2, false)).toEqual(expected);
    expect(onboardCameraOptions(Number.NaN, false)).toEqual(expected);
  });

  it("opts out of the chase speed lag so the nose stays locked", () => {
    expect(onboardCameraOptions(1, false).ignoreSpeedLag).toBe(true);
    expect(onboardCameraOptions(1, true).ignoreSpeedLag).toBe(true);
  });
});

describe("follow camera heading", () => {
  it("非法 yawTimeConstant 回退默认，不把平滑跟随变成逐帧瞬移", () => {
    const step = (yawTimeConstant: number): number => {
      const state = { yaw: 0, ready: true };
      for (let frame = 0; frame < 5; frame++) {
        stepFollowCameraYaw(state, { yaw: 0.5 }, 1 / 60, { yawTimeConstant });
      }
      return state.yaw;
    };
    const expected = step(0.25);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      expect(step(bad), `${bad}`).toBeCloseTo(expected, 6);
    }
  });

  it("scales chase response with playback rate but keeps realign gentle", () => {
    expect(followCameraOptions(0.5, false)).toEqual({ yawTimeConstant: 0.5, maxYawRate: 4 });
    expect(followCameraOptions(2, false)).toEqual({ yawTimeConstant: 0.125, maxYawRate: 16 });
    expect(followCameraOptions(2, true)).toEqual({ yawTimeConstant: 0.06, maxYawRate: 8 });
    expect(followCameraOptions(Number.NaN, false)).toEqual(followCameraOptions(1, false));
  });

  it("keeps chase lag proportional to playback rate for the same heading sweep", () => {
    const meanLag = (rate: number): number => {
      const state = { yaw: 0, ready: true };
      const dt = 1 / 60;
      let total = 0;
      for (let frame = 1; frame <= 240; frame++) {
        const simulatedSeconds = frame * dt * rate;
        const target = Math.sin(simulatedSeconds) * 0.8;
        const yaw = stepFollowCameraYaw(state, { yaw: target, speed: 6 }, dt, {
          teleportThreshold: Math.PI,
          ...followCameraOptions(rate, false),
        });
        total += Math.abs(angleDelta(yaw, target));
      }
      return total / 240;
    };
    const slow = meanLag(1);
    const fast = meanLag(2);
    expect(Math.abs(fast - slow)).toBeLessThan(slow * 0.25);
  });

  it("shortens position smoothing with playback rate so spatial lag stays proportional", () => {
    expect(followPositionTimeConstant(0.18, 0.5)).toBeCloseTo(0.36, 6);
    expect(followPositionTimeConstant(0.18, 1)).toBeCloseTo(0.18, 6);
    expect(followPositionTimeConstant(0.18, 2)).toBeCloseTo(0.09, 6);
    expect(followPositionTimeConstant(0.18, Number.NaN)).toBeCloseTo(0.18, 6);
  });

  it("非有限或非正基础时间常数回退为 0，不污染位置平滑", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -0.1]) {
      expect(followPositionTimeConstant(bad, 2)).toBe(0);
    }
  });

  it("非法最大角速度回退为默认值，不反向翻转朝向", () => {
    for (const badRate of [Number.NaN, Number.POSITIVE_INFINITY, 0, -4]) {
      const state = { yaw: 0, ready: true };
      const yaw = stepFollowCameraYaw(state, { yaw: 0.5 }, 1 / 60, { maxYawRate: badRate });
      expect(Number.isFinite(yaw)).toBe(true);
      expect(yaw).toBeGreaterThan(0);
      expect(yaw).toBeLessThanOrEqual(0.5);
    }
  });

  it("非法传送阈值回退为默认值，不把正常转向误判为传送", () => {
    for (const badThreshold of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      const state = { yaw: 0, ready: true };
      const yaw = stepFollowCameraYaw(state, { yaw: 0.05 }, 1 / 60, { teleportThreshold: badThreshold });
      // 默认阈值远大于 0.05，应平滑跟随而不是直接跳到 0.05。
      expect(yaw).toBeGreaterThan(0);
      expect(yaw).toBeLessThan(0.05);
    }
  });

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

  it("does not treat a single stalled frame as a teleport", () => {
    const state = { yaw: 0, ready: true };
    const yaw = stepFollowCameraYaw(state, { yaw: 0.9 }, 0.085);
    const moved = angleDelta(0, yaw);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.9);
  });

  it("caps the heading change of a long frame by its elapsed time", () => {
    const state = { yaw: 0, ready: true };
    const yaw = stepFollowCameraYaw(state, { yaw: 1.4 }, 0.1, { maxYawRate: 4 });
    const moved = angleDelta(0, yaw);
    expect(moved).toBeCloseTo(0.4, 6);
  });

  it("eases the camera heading slightly at higher speed", () => {
    const slow = { yaw: 0, ready: true };
    const fast = { yaw: 0, ready: true };
    for (let index = 0; index < 12; index++) {
      stepFollowCameraYaw(slow, { yaw: 0.25, speed: 0.5 }, 1 / 60);
      stepFollowCameraYaw(fast, { yaw: 0.25, speed: 3.5 }, 1 / 60);
    }
    expect(fast.yaw).toBeLessThan(slow.yaw);
    expect(fast.yaw).toBeGreaterThan(0);
  });

  it("bounds the speed lag so fast turns keep a predictable yaw rate", () => {
    const normal = { yaw: 0, ready: true };
    const extreme = { yaw: 0, ready: true };
    const step = 1 / 60;
    for (let frame = 0; frame < 12; frame++) {
      stepFollowCameraYaw(normal, { yaw: 0.6, speed: 7 }, step);
      stepFollowCameraYaw(extreme, { yaw: 0.6, speed: 40 }, step);
    }
    expect(extreme.yaw).toBeCloseTo(normal.yaw, 6);
  });

  it("does not let extreme speed stall the camera behind the car", () => {
    const normal = { yaw: 0, ready: true };
    const extreme = { yaw: 0, ready: true };
    const step = 1 / 60;
    let normalError = 0;
    let extremeError = 0;
    for (let frame = 0; frame < 120; frame++) {
      const target = Math.sin(frame / 20) * 0.5;
      stepFollowCameraYaw(normal, { yaw: target, speed: 7 }, step);
      stepFollowCameraYaw(extreme, { yaw: target, speed: 40 }, step);
      normalError = Math.max(normalError, Math.abs(angleDelta(normal.yaw, target)));
      extremeError = Math.max(extremeError, Math.abs(angleDelta(extreme.yaw, target)));
    }
    expect(extremeError, "bounded lag tracks like normal speed").toBeLessThan(normalError * 1.35 + 1e-6);
  });

  it("tracks at the same lag at any speed when the chase lag is ignored", () => {
    const slow = { yaw: 0, ready: true };
    const fast = { yaw: 0, ready: true };
    const step = 1 / 60;
    for (let frame = 0; frame < 120; frame++) {
      const target = Math.sin(frame / 20) * 0.5;
      stepFollowCameraYaw(slow, { yaw: target, speed: 0.5 }, step, { ignoreSpeedLag: true });
      stepFollowCameraYaw(fast, { yaw: target, speed: 40 }, step, { ignoreSpeedLag: true });
    }
    expect(fast.yaw).toBeCloseTo(slow.yaw, 9);
  });
});
