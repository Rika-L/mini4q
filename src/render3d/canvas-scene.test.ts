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

  it("空字符串 uid 与未选中编码不同，不复用无选中缓存帧", () => {
    expect(encodeCanvasStaticKey("")).toBe("0:|");
    expect(encodeCanvasStaticKey("")).not.toBe(encodeCanvasStaticKey(null));
    expect(encodeCanvasStaticKey("", ["a"])).not.toBe(encodeCanvasStaticKey(null, ["a"]));
  });

  it("畸形非字符串 uid 不会让缓存键编码抛错", () => {
    expect(() => encodeCanvasStaticKey(null, [null, undefined, 42] as never)).not.toThrow();
    expect(() => encodeCanvasStaticKey(42 as never, ["a"])).not.toThrow();
    const key = encodeCanvasStaticKey(null, [null, undefined, 42] as never);
    expect(typeof key).toBe("string");
    expect(key).toBe(encodeCanvasStaticKey(null, [null, undefined, 42] as never));
  });
});
