import { describe, expect, it } from "vitest";
import { isBrakeKey } from "./brake-key";

describe("isBrakeKey", () => {
  it("空格与回车控制刹车，含旧版 Spacebar 键值", () => {
    for (const key of [" ", "Spacebar", "Enter"]) expect(isBrakeKey(key)).toBe(true);
  });

  it("其它按键不触发刹车，保留键盘导航", () => {
    for (const key of ["Tab", "Escape", "Space", "p", "", "Shift"]) expect(isBrakeKey(key)).toBe(false);
  });
});
