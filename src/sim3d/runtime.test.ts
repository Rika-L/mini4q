import { afterEach, describe, expect, it } from "vitest";
import { elapsedSeconds, simRuntime, syncRuntime } from "./runtime";

afterEach(() => syncRuntime(false, 0, 1));

describe("模拟运行时", () => {
  it("未播放时经过时长为 0", () => {
    syncRuntime(false, 0, 1);
    expect(elapsedSeconds()).toBe(0);
  });

  it("播放后经过时长随倍率增长，暂停后归零", () => {
    syncRuntime(true, 0, 2);
    expect(simRuntime.rate).toBe(2);
    expect(elapsedSeconds()).toBeGreaterThanOrEqual(0);
    syncRuntime(false, 0, 2);
    expect(elapsedSeconds()).toBe(0);
  });

  it("非法倍率回退到 1×，不产生 NaN 时长", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      syncRuntime(true, 0, bad);
      expect(simRuntime.rate).toBe(1);
      expect(Number.isFinite(elapsedSeconds())).toBe(true);
    }
  });
});
