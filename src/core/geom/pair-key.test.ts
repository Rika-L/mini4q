import { describe, expect, it } from "vitest";
import { decodePair, encodePair } from "./pair-key";

describe("模块对编码", () => {
  it("编码结果与 a*2^32+b 公式一致", () => {
    for (const [a, b] of [[0, 0], [0, 5], [1, 0], [3, 5], [42, 65535], [65535, 0]]) {
      expect(encodePair(a, b)).toBe(a * 0x100000000 + b);
    }
  });

  it("解码可还原原始模块对", () => {
    for (const [a, b] of [[0, 0], [0, 5], [1, 0], [3, 5], [42, 65535], [65535, 65535]]) {
      expect(decodePair(encodePair(a, b))).toEqual([a, b]);
    }
  });

  it("indices above 65535 do not collide or wrap", () => {
    const pairs: Array<[number, number]> = [
      [0, 65535],
      [1, 0],
      [65535, 65535],
      [65536, 0],
      [65535, 65536],
      [65536, 65536],
      [70000, 12345],
    ];
    for (const pair of pairs) expect(decodePair(encodePair(...pair))).toEqual(pair);
    expect(encodePair(65536, 0)).not.toBe(encodePair(65535, 65536));
  });

  it("无法精确编码的安全整数范围之外与负数下标不产生错误解码", () => {
    const unsafeA = Number.MAX_SAFE_INTEGER + 2;
    const unsafeB = Number.MAX_SAFE_INTEGER + 4;
    expect(() => encodePair(unsafeA, unsafeB)).toThrow(RangeError);
    expect(() => encodePair(-1, 0)).toThrow(RangeError);
    expect(() => encodePair(0, -1)).toThrow(RangeError);
    expect(() => decodePair(Number.NaN)).toThrow(RangeError);
    expect(() => decodePair(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
