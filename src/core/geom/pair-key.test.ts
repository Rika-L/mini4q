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
});
