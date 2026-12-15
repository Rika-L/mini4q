import { describe, expect, it } from "vitest";
import { byteToHex, clamp01, hexToRgb } from "./color";

describe("颜色工具", () => {
  it("clamp01 钳制到 0～1", () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(2)).toBe(1);
  });

  it("byteToHex 钳制并输出两位小写十六进制", () => {
    expect(byteToHex(0)).toBe("00");
    expect(byteToHex(255)).toBe("ff");
    expect(byteToHex(300)).toBe("ff");
    expect(byteToHex(18.6)).toBe("13");
  });

  it("hexToRgb 解析 #rrggbb", () => {
    expect(hexToRgb("#1e293b")).toEqual([30, 41, 59]);
  });
});
