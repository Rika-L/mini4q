import { describe, expect, it } from "vitest";
import { colorChannels, mixColor } from "./geometry";

/** 显式实现：不复用被测模块的解析/缓存路径，作为颜色缓存的回归基准。 */
function referenceColorChannels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  const encode = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return [encode((value >> 16) & 255), encode((value >> 8) & 255), encode(value & 255)];
}

function referenceMixColor(a: string, b: string, ratio: number): string {
  const toByte = (hex: string, index: number) => (Number.parseInt(hex.slice(1), 16) >> (16 - index * 8)) & 255;
  const bytes = [0, 1, 2].map((index) =>
    Math.round(toByte(a, index) + (toByte(b, index) - toByte(a, index)) * Math.max(0, Math.min(1, ratio))),
  );
  return `#${bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

describe("3D 颜色缓存", () => {
  it("线性通道与显式解析逐字节一致（含缓存命中）", () => {
    const colors = ["#f6f5f0", "#000000", "#ffffff", "#38bdf8", "#e4d85b", "#a78bfa", "#fdba74"];
    for (const hex of colors) {
      const expected = referenceColorChannels(hex);
      expect(colorChannels(hex), hex).toEqual(expected);
      expect(colorChannels(hex), `${hex} 缓存命中`).toEqual(expected);
    }
  });

  it("混色在有缓存与无缓存时结果一致", () => {
    const pairs: Array<[string, string, number]> = [
      ["#f6f5f0", "#e4d85b", 1],
      ["#f6f5f0", "#65a5ef", 0.5],
      ["#000000", "#ffffff", 0.5],
      ["#CBB3ED", "#D1D5D5", 0.55],
    ];
    for (const [a, b, ratio] of pairs) {
      const expected = referenceMixColor(a, b, ratio);
      expect(mixColor(a, b, ratio)).toBe(expected);
      expect(mixColor(a, b, ratio)).toBe(expected);
    }
  });

  it("越界比例按夹紧后的值共享缓存且结果一致", () => {
    expect(mixColor("#000000", "#ffffff", -1)).toBe("#000000");
    expect(mixColor("#000000", "#ffffff", 2)).toBe("#ffffff");
    expect(mixColor("#000000", "#ffffff", Number.NaN)).toBe("#000000");
    expect(mixColor("#000000", "#ffffff", Number.POSITIVE_INFINITY)).toBe("#000000");
    expect(mixColor("#000000", "#ffffff", 0.5)).toBe(mixColor("#000000", "#ffffff", 0.5000001));
  });

  it("大小写不同的等价颜色共享混色缓存", () => {
    const expected = mixColor("#000000", "#ffffff", 0.5);
    expect(mixColor("#000000", "#FFFFFF", 0.5)).toBe(expected);
    expect(mixColor("#000000", "#FFFFFF", 0.5)).toBe(expected);
  });

  it("非字符串颜色不会抛错，按无效色回退", () => {
    const fallback = mixColor("", "#ffffff", 0.5);
    for (const bad of [undefined, null, 42, {}, true]) {
      const value = bad as unknown as string;
      expect(colorChannels(value)).toEqual([0, 0, 0]);
      expect(mixColor(value, "#ffffff", 0.5)).toBe(fallback);
      expect(mixColor("#000000", value, 0.5)).toBe(mixColor("#000000", "", 0.5));
    }
  });
});
