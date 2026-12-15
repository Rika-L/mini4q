import { describe, expect, it } from "vitest";
import { cycleCameraMode, cyclePlaybackRate, resolveSimulatorAction } from "./simulator-shortcuts";

const noModifiers = { ctrl: false, meta: false, alt: false, shift: false };

describe("resolveSimulatorAction", () => {
  it("映射 P/R/C 到对应动作", () => {
    expect(resolveSimulatorAction("p", "keydown", false, false, noModifiers)).toBe("toggle");
    expect(resolveSimulatorAction("R", "keydown", false, false, noModifiers)).toBe("reset");
    expect(resolveSimulatorAction("c", "keydown", false, false, noModifiers)).toBe("clearStats");
    expect(resolveSimulatorAction("v", "keydown", false, false, noModifiers)).toBe("cycleCamera");
    expect(resolveSimulatorAction("S", "keydown", false, false, noModifiers)).toBe("cycleRate");
  });

  it("输入框、keyup、长按重复与修饰键不触发", () => {
    expect(resolveSimulatorAction("p", "keydown", false, true, noModifiers)).toBeNull();
    expect(resolveSimulatorAction("p", "keyup", false, false, noModifiers)).toBeNull();
    expect(resolveSimulatorAction("p", "keydown", true, false, noModifiers)).toBeNull();
    expect(resolveSimulatorAction("p", "keydown", false, false, { ctrl: true, meta: false, alt: false, shift: false })).toBeNull();
    expect(resolveSimulatorAction("p", "keydown", false, false, { ctrl: false, meta: true, alt: false, shift: false })).toBeNull();
    expect(resolveSimulatorAction("p", "keydown", false, false, { ctrl: false, meta: false, alt: true, shift: false })).toBeNull();
    expect(resolveSimulatorAction("p", "keydown", false, false, { ctrl: false, meta: false, alt: false, shift: true })).toBeNull();
  });

  it("其它按键不触发", () => {
    expect(resolveSimulatorAction("x", "keydown", false, false, noModifiers)).toBeNull();
    expect(resolveSimulatorAction(" ", "keydown", false, false, noModifiers)).toBeNull();
  });

  it("损坏的按键与修饰键容器不抛错，非法按键忽略、非法修饰键按无修饰处理", () => {
    for (const badKey of [null, undefined, 42, { key: "p" }]) {
      expect(resolveSimulatorAction(badKey as never, "keydown", false, false, noModifiers)).toBeNull();
    }
    for (const badModifiers of [null, undefined, 42, "modifiers"]) {
      let action: ReturnType<typeof resolveSimulatorAction>;
      expect(() => { action = resolveSimulatorAction("p", "keydown", false, false, badModifiers as never); }).not.toThrow();
      expect(action!).toBe("toggle");
    }
  });
});

describe("cycleCameraMode", () => {
  it("按环绕 → 跟随 → 小车视角顺序循环", () => {
    expect(cycleCameraMode("orbit")).toBe("follow");
    expect(cycleCameraMode("follow")).toBe("onboard");
    expect(cycleCameraMode("onboard")).toBe("orbit");
  });
});

describe("cyclePlaybackRate", () => {
  it("按 0.5× → 1× → 2× 顺序循环", () => {
    expect(cyclePlaybackRate(0.5)).toBe(1);
    expect(cyclePlaybackRate(1)).toBe(2);
    expect(cyclePlaybackRate(2)).toBe(0.5);
    expect(cyclePlaybackRate(999)).toBe(0.5);
  });
});
