import { describe, expect, it } from "vitest";
import { colorChannels, mixColor } from "@/render3d/geometry";
import { hexToRgb } from "./color";

describe("S1029 三位十六进制颜色", () => {
  it("hexToRgb 展开 #rgb 为对应的 #rrggbb", () => {
    expect(hexToRgb("#fff")).toEqual(hexToRgb("#ffffff"));
    expect(hexToRgb("#f00")).toEqual(hexToRgb("#ff0000"));
    expect(hexToRgb("#1E3")).toEqual(hexToRgb("#11EE33"));
  });

  it("3D 颜色通道与混色接受 #rgb", () => {
    expect(colorChannels("#fff")).toEqual(colorChannels("#ffffff"));
    expect(colorChannels("#f00")).toEqual(colorChannels("#ff0000"));
    expect(mixColor("#fff", "#000", 0.5)).toBe("#808080");
    expect(mixColor("#fff", "#000", 0.5)).toBe(mixColor("#ffffff", "#000000", 0.5));
  });
});
