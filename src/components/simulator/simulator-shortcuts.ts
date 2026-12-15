/** 模拟器快捷键动作，供键盘事件解析与处理共用。 */
export type SimulatorAction = "toggle" | "reset" | "clearStats" | null;

/**
 * 把键盘事件解析成模拟器动作。使用 P/R/C 而非空格：
 * 空格在刹车按钮聚焦时会触发刹车，全局占用会与按钮语义冲突。
 * - P：播放/暂停
 * - R：重置车辆
 * - C：清除统计
 * 仅在 keydown 且非重复、不在输入框、不带修饰键时触发。
 */
export function resolveSimulatorAction(
  key: string,
  type: "keydown" | "keyup",
  repeat: boolean,
  inTextField: boolean,
  modifiers: { ctrl: boolean; meta: boolean; alt: boolean },
): SimulatorAction {
  if (inTextField || type !== "keydown" || repeat) return null;
  if (modifiers.ctrl || modifiers.meta || modifiers.alt) return null;
  switch (key.toLowerCase()) {
    case "p": return "toggle";
    case "r": return "reset";
    case "c": return "clearStats";
    default: return null;
  }
}
