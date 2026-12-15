import { describe, expect, it } from "vitest";
import { byteToHex, hexToRgb } from "./color";

describe("颜色工具", () => {
  it("byteToHex 钳制并输出两位小写十六进制", () => {
    expect(byteToHex(0)).toBe("00");
    expect(byteToHex(255)).toBe("ff");
    expect(byteToHex(300)).toBe("ff");
    expect(byteToHex(18.6)).toBe("13");
  });

  it("byteToHex 对非有限数值回退 00，不产生 NaN/Infinity 文案", () => {
    expect(byteToHex(Number.NaN)).toBe("00");
    expect(byteToHex(Number.POSITIVE_INFINITY)).toBe("00");
    expect(byteToHex(Number.NEGATIVE_INFINITY)).toBe("00");
  });

  it("hexToRgb 解析 #rrggbb", () => {
    expect(hexToRgb("#1e293b")).toEqual([30, 41, 59]);
    expect(hexToRgb("#1E293B")).toEqual([30, 41, 59]);
  });

  it("hexToRgb 对格式错误的输入回退黑色", () => {
    for (const hex of ["1e293b", "#1e29", "#1e293b8", "#gg0000", "#1e-93b", "# 00000"]) {
      expect(hexToRgb(hex)).toEqual([0, 0, 0]);
    }
  });

  it("hexToRgb 对非字符串输入回退黑色而不抛错", () => {
    for (const hex of [null, undefined, 42, {}, ["#1e293b"]]) {
      expect(() => hexToRgb(hex as never)).not.toThrow();
      expect(hexToRgb(hex as never)).toEqual([0, 0, 0]);
    }
  });
});
