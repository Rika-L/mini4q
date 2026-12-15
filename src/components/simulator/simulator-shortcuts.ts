import { SIM_PLAYBACK_RATES, type SimCameraMode } from "@/sim3d/freebody-types";

/** 模拟器快捷键动作，供键盘事件解析与处理共用。 */
export type SimulatorAction = "toggle" | "reset" | "clearStats" | "cycleCamera" | "cycleRate" | null;

/** 相机模式循环顺序，与控制栏按钮顺序一致。 */
const CAMERA_ORDER: SimCameraMode[] = ["orbit", "follow", "onboard"];

/** 切到下一个相机模式，到末尾后回到开头。 */
export function cycleCameraMode(current: SimCameraMode): SimCameraMode {
  const index = CAMERA_ORDER.indexOf(current);
  return CAMERA_ORDER[(index + 1 + CAMERA_ORDER.length) % CAMERA_ORDER.length]!;
}

/** 切到下一个播放倍率，到末尾后回到第一个。未知倍率从头开始。 */
export function cyclePlaybackRate(current: number): number {
  const index = SIM_PLAYBACK_RATES.indexOf(current as typeof SIM_PLAYBACK_RATES[number]);
  return SIM_PLAYBACK_RATES[(index + 1 + SIM_PLAYBACK_RATES.length) % SIM_PLAYBACK_RATES.length]!;
}

/**
 * 把键盘事件解析成模拟器动作。使用 P/R/C 而非空格：
 * 空格在刹车按钮聚焦时会触发刹车，全局占用会与按钮语义冲突。
 * - P：播放/暂停
 * - R：重置车辆
 * - C：清除统计
 * - V：循环切换视角（环绕 → 跟随 → 小车视角）
 * - S：循环切换播放倍率（0.5× → 1× → 2×）
 * 仅在 keydown 且非重复、不在输入框、不带修饰键时触发。
 * Shift 会改写 key 的大小写、破坏映射，也一并视为修饰键。
 */
export function resolveSimulatorAction(
  key: string,
  type: "keydown" | "keyup",
  repeat: boolean,
  inTextField: boolean,
  modifiers: { ctrl: boolean; meta: boolean; alt: boolean; shift: boolean },
): SimulatorAction {
  if (inTextField || type !== "keydown" || repeat) return null;
  // 键盘事件/外部上报可能写坏按键或修饰键容器；非字符串按未知键、非对象按无修饰键处理，
  // 避免读取 toLowerCase/ctrl 抛 TypeError 中断模拟器快捷键。
  const flags = modifiers && typeof modifiers === "object" ? modifiers : undefined;
  if (flags?.ctrl || flags?.meta || flags?.alt || flags?.shift) return null;
  if (typeof key !== "string") return null;
  switch (key.toLowerCase()) {
    case "p": return "toggle";
    case "r": return "reset";
    case "c": return "clearStats";
    case "v": return "cycleCamera";
    case "s": return "cycleRate";
    default: return null;
  }
}
