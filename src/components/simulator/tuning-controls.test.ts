import { describe, expect, it } from "vitest";
import { PHYSICS_PARAM_UI_RANGES, type PhysicsParams } from "@/sim3d/freebody-types";
import { TUNING_CONTROLS, parseTuningInput } from "./tuning-controls";

const params: PhysicsParams = {
  massKg: 0.15,
  engineForce: 1.6,
  stallForce: 1.6,
  brakeForce: 1.2,
  rollingResistance: 0.012,
  dragCoefficient: 0.012,
  wheelGrip: 9,
  lateralGripMu: 0.95,
  frictionCircleStrength: 0.5,
  driveBias: 0.1,
  wallFriction: 0.008,
  wallAssist: 4,
  restitution: 0.02,
  gravity: 9.81,
  maxSpeed: 3.2,
};

describe("TUNING_CONTROLS", () => {
  it("覆盖滑块面板全部参数，且与公开范围保持一致", () => {
    expect(TUNING_CONTROLS.map((control) => control.key).sort()).toEqual(Object.keys(PHYSICS_PARAM_UI_RANGES).sort());
    for (const control of TUNING_CONTROLS) {
      expect(control.range).toEqual(PHYSICS_PARAM_UI_RANGES[control.key]);
    }
  });

  it("标签、数值输入和滑块使用同一个无障碍名称", () => {
    for (const control of TUNING_CONTROLS) {
      expect(control.label).toBeTruthy();
      expect(control.inputLabel).toBe(control.label);
      expect(control.sliderLabel).toBe(control.label);
    }
  });
});

describe("parseTuningInput", () => {
  it("接受范围内的数字与等价文本", () => {
    for (const control of TUNING_CONTROLS) {
      const [min, max] = control.range;
      expect(parseTuningInput(min, control)).toBe(min);
      expect(parseTuningInput(String(max), control)).toBe(max);
    }
  });

  it("空值、非法值与越界值返回 null，避免提交空输入或污染状态", () => {
    const control = TUNING_CONTROLS[0]!;
    const [min, max] = control.range;
    for (const value of ["", "   ", "abc", null, undefined, NaN, Infinity]) {
      expect(parseTuningInput(value as never, control)).toBeNull();
    }
    expect(parseTuningInput(min - 1, control)).toBeNull();
    expect(parseTuningInput(max + 1, control)).toBeNull();
  });

  it("输入值按面板精度归一，与滑块步长的显示口径一致", () => {
    const control = TUNING_CONTROLS.find((item) => item.key === "wallFriction")!;
    expect(parseTuningInput("0.00751", control)).toBeCloseTo(0.008);
  });

  it("rejects corrupted control configs instead of rounding at fractional precision", () => {
    const control = TUNING_CONTROLS[0]!;
    for (const broken of [null, undefined, 42, {}, { ...control, range: null }, { ...control, digits: 1.5 }]) {
      expect(parseTuningInput(2, broken as never)).toBeNull();
    }
  });
});
