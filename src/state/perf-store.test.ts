import { describe, expect, it } from "vitest";
import { measurePrepare, usePerfStore } from "./perf-store";

describe("measurePrepare", () => {
  it("只计时并返回结果，不在渲染期间写性能 store", () => {
    const before = usePerfStore.getState();
    const sample = measurePrepare(
      () => ({ faces: [1, 2, 3] }),
      (result) => result.faces.length,
    );

    expect(sample.result.faces).toEqual([1, 2, 3]);
    expect(sample.faces).toBe(3);
    expect(sample.prepareMs).toBeGreaterThanOrEqual(0);
    expect(usePerfStore.getState()).toBe(before);
  });
});
