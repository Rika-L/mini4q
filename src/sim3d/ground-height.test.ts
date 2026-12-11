import { describe, expect, it } from "vitest";
import { DEFAULT_GROUND_HEIGHT_CONFIG, smoothGroundHeight } from "./ground-height";

const DT = 1 / 60;

describe("smoothGroundHeight", () => {
  it("无效输入保持有限值，不会传播 NaN", () => {
    expect(smoothGroundHeight(0.4, NaN, DT, false)).toBe(0.4);
    expect(smoothGroundHeight(NaN, 0.4, DT, false)).toBe(0.4);
    expect(smoothGroundHeight(NaN, NaN, DT, false)).toBe(0);
    expect(smoothGroundHeight(0.4, 0.1, 0, false)).toBe(0.1);
    expect(smoothGroundHeight(0.4, 0.1, NaN, false)).toBe(0.1);
  });

  it("小抖动按比例衰减，而不是逐帧全量跟随", () => {
    const next = smoothGroundHeight(0.1, 0, DT, false);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(0.1);
    // 平地 tau=0.08，1/60 帧的指数步长约 0.019m
    expect(next).toBeCloseTo(0.1 * (1 - Math.exp(-DT / DEFAULT_GROUND_HEIGHT_CONFIG.flatTau)), 6);
  });

  it("单帧 0.3m 命中跳变被限幅，不会瞬移", () => {
    const next = smoothGroundHeight(0.3, 0, DT, false);
    expect(next).toBeLessThanOrEqual(DEFAULT_GROUND_HEIGHT_CONFIG.flatMaxSpeed * DT + 1e-9);
    expect(next).toBeGreaterThan(0);
  });

  it("坡道比平地跟得更快，但没有明显滞后", () => {
    const flat = smoothGroundHeight(0.3, 0, DT, false);
    const slope = smoothGroundHeight(0.3, 0, DT, true);
    expect(slope).toBeGreaterThan(flat);

    let y = 0;
    for (let frame = 0; frame < 12; frame++) y = smoothGroundHeight(0.3, y, DT, true);
    expect(y).toBeCloseTo(0.3, 3);
    expect(y).toBeLessThanOrEqual(0.3);
  });

  it("持续阶跃单调收敛、不越过目标", () => {
    let y = 0;
    let previous = 0;
    for (let frame = 0; frame < 30; frame++) {
      y = smoothGroundHeight(0.25, y, DT, false);
      expect(y).toBeGreaterThanOrEqual(previous);
      expect(y).toBeLessThanOrEqual(0.25);
      previous = y;
    }
    expect(y).toBeCloseTo(0.25, 3);
  });

  it("切后台后的超大 delta 被夹住", () => {
    const next = smoothGroundHeight(0.3, 0, 10, false);
    expect(next).toBeLessThanOrEqual(DEFAULT_GROUND_HEIGHT_CONFIG.flatMaxSpeed * DEFAULT_GROUND_HEIGHT_CONFIG.maxDelta + 1e-9);
  });

  it("误差足够小时直接吸附，消除长期残差", () => {
    expect(smoothGroundHeight(0.2, 0.199, DT, false)).toBe(0.2);
  });
});
