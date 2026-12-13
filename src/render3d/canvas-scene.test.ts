import { describe, expect, it } from "vitest";
import { encodeCanvasStaticKey } from "./canvas-scene";

describe("encodeCanvasStaticKey", () => {
  it("不会把含分隔符的 uid 与多个 uid 混为同一个缓存键", () => {
    expect(encodeCanvasStaticKey(null, ["a,b"])).not.toBe(encodeCanvasStaticKey(null, ["a", "b"]));
  });

  it("对相同选择保持稳定，对不同 head 与顺序敏感", () => {
    expect(encodeCanvasStaticKey("a", ["b", "c"])).toBe(encodeCanvasStaticKey("a", ["b", "c"]));
    expect(encodeCanvasStaticKey("a", ["b", "c"])).not.toBe(encodeCanvasStaticKey("b", ["c", "a"]));
    expect(encodeCanvasStaticKey("a", ["b", "c"])).not.toBe(encodeCanvasStaticKey("a", ["c", "b"]));
  });
});
