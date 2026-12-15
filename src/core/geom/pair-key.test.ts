import { describe, expect, it } from "vitest";
import { decodePair, encodePair } from "./pair-key";

describe("模块对编码", () => {
  it("编码结果与原有 a*65536+b 公式一致", () => {
    for (const [a, b] of [[0, 0], [0, 5], [1, 0], [3, 5], [42, 65535], [65535, 0]]) {
      expect(encodePair(a, b)).toBe(a * 65536 + b);
    }
  });

  it("解码可还原原始模块对", () => {
    for (const [a, b] of [[0, 0], [0, 5], [1, 0], [3, 5], [42, 65535], [65535, 65535]]) {
      expect(decodePair(encodePair(a, b))).toEqual([a, b]);
    }
  });
});
