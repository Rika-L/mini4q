import { describe, expect, it } from "vitest";
import { DEFAULT_DYNAMICS, dragCoefficient, stepDynamics, type DynamicsParams, type DynamicsState } from "./dynamics";

function run(params: DynamicsParams, slope: number, powered: boolean, seconds: number, initialSpeed = 0): DynamicsState {
  let state: DynamicsState = { distance: 0, speed: initialSpeed, slope, airborne: false };
  const dt = 1 / 120;
  for (let i = 0; i < seconds / dt; i++) state = stepDynamics(state, params, slope, powered, dt);
  return state;
}

describe("小车纵向动力学", () => {
  it("平地上从静止加速并收敛到终速附近", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: dragCoefficient(DEFAULT_DYNAMICS.engineForce, 4) };
    const state = run(params, 0, true, 12);
    expect(state.speed).toBeGreaterThan(2);
    expect(state.speed).toBeLessThanOrEqual(params.maxSpeed);
    expect(state.distance).toBeGreaterThan(10);
  });

  it("上坡速度明显低于平地", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: dragCoefficient(DEFAULT_DYNAMICS.engineForce, 4) };
    const flat = run(params, 0, true, 6).speed;
    const uphill = run(params, 0.25, true, 6).speed;
    expect(uphill).toBeLessThan(flat * 0.8);
  });

  it("下坡速度高于平地", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: dragCoefficient(DEFAULT_DYNAMICS.engineForce, 4) };
    const flat = run(params, 0, true, 6).speed;
    const downhill = run(params, -0.25, true, 6).speed;
    expect(downhill).toBeGreaterThan(flat);
  });

  it("无动力时逐渐减速直至停止", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: dragCoefficient(DEFAULT_DYNAMICS.engineForce, 4) };
    const coasting = run(params, 0, false, 12, 3);
    expect(coasting.speed).toBeLessThan(0.1);
  });

  it("陡坡上无动力会明显减速（重力拉回）", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: dragCoefficient(DEFAULT_DYNAMICS.engineForce, 4) };
    const steep = run(params, 0.4, false, 1, 3).speed;
    const gentle1s = run(params, 0.05, false, 1, 3).speed;
    expect(steep).toBeLessThan(gentle1s * 0.8);
  });

  it("速度永不为负且不超过上限", () => {
    const params = { ...DEFAULT_DYNAMICS, dragK: 0 };
    const state = run(params, -2, true, 10);
    expect(state.speed).toBeGreaterThanOrEqual(0);
    expect(state.speed).toBeLessThanOrEqual(params.maxSpeed);
  });
});
