/** 刹车按钮的可交互按键：空格与回车；其余按键不控制刹车，避免拦截 Tab 等导航键。 */
export function isBrakeKey(key: string): boolean {
  return key === " " || key === "Spacebar" || key === "Enter";
}
