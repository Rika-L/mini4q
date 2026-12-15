import { describe, expect, it } from "vitest";
import { kunlunMatch } from "./kunlun-map";

describe("kunlunMatch", () => {
  it("映射表与昆仑目录里的零件都能匹配", () => {
    expect(kunlunMatch("cliff-15")?.id).toBe("jump-15cm");
    expect(kunlunMatch("start")).toBeDefined();
  });

  it("未知 id 与原型链键不匹配", () => {
    expect(kunlunMatch("unknown-piece")).toBeUndefined();
    for (const key of ["__proto__", "constructor", "toString"]) {
      expect(kunlunMatch(key), key).toBeUndefined();
    }
  });
});
