import { describe, expect, it } from "vitest";
import { createTrack } from "@/core/model/factory";
import { isDraftAlreadySaved } from "./use-track-persistence";

describe("isDraftAlreadySaved 容忍损坏赛道对象", () => {
  const saved = createTrack({ name: "T" });

  it("合法对象仍按 id/name/updatedAt 三者一致判断", () => {
    expect(isDraftAlreadySaved({ ...saved }, saved)).toBe(true);
    expect(isDraftAlreadySaved({ ...saved, name: "T2" }, saved)).toBe(false);
  });

  it("空值或非对象按未保存处理，不抛 TypeError", () => {
    for (const bad of [null, undefined, 42, "track"]) {
      expect(() => isDraftAlreadySaved(bad as never, saved)).not.toThrow();
      expect(isDraftAlreadySaved(bad as never, saved)).toBe(false);
      expect(isDraftAlreadySaved(saved, bad as never)).toBe(false);
    }
  });

  it("损坏 getter 抛错时保留草稿而不是误判已保存", () => {
    const hostile = {} as typeof saved;
    Object.defineProperty(hostile, "id", {
      get() {
        throw new Error("broken");
      },
    });
    expect(() => isDraftAlreadySaved(hostile, saved)).not.toThrow();
    expect(isDraftAlreadySaved(hostile, saved)).toBe(false);
  });
});
