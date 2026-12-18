import { describe, expect, it } from "vitest";
import { summarizeWindow } from "./perf-store";

describe("S1277 性能滑窗统计不共享可变缓冲", () => {
  it("重复值不影响 P95 选择，结果与普通排序一致", () => {
    const values = [5, 5, 5, 5, 5, 5, 5, 1, 9, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    const sorted = [...values].sort((left, right) => left - right);
    const expectedP95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;
    expect(summarizeWindow(values, values.length).p95).toBe(expectedP95);
  });

  it("任意顺序的样本都得到与排序相同的 P95", () => {
    for (const values of [
      [9, 8, 7, 6, 5, 4, 3, 2, 1],
      [5, 1, 9, 2, 8, 3, 7, 4, 6],
      [1, 1, 1, 9, 1, 1, 1, 1, 1],
      [3, 3, 2, 2, 1, 1, 9, 9, 8],
    ]) {
      const sorted = [...values].sort((left, right) => left - right);
      const expectedP95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;
      expect(summarizeWindow(values, values.length).p95).toBe(expectedP95);
    }
  });
});
