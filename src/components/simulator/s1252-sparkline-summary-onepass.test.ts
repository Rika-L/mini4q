import { describe, expect, it } from "vitest";
import { sparklineSummary } from "./speed-sparkline";

describe("sparklineSummary 单次遍历口径不变", () => {
  it("普通采样的数量/峰值/均值/趋势保持一致", () => {
    expect(sparklineSummary([10, 20, 30])).toBe("速度曲线，最近 3 个采样，最高 30 公里每小时，平均 20 公里每小时，整体上升");
    expect(sparklineSummary([30, 20, 10])).toContain("整体下降");
    expect(sparklineSummary([20, 21, 20])).toContain("整体持平");
  });

  it("非有限采样与坏容器仍降级", () => {
    expect(sparklineSummary([10, Number.NaN, 30])).toContain("2 个采样");
    for (const bad of [null, undefined, 42, {}]) {
      expect(sparklineSummary(bad as never)).toContain("暂无采样");
    }
  });

  it("极大有限采样不产生 NaN/Infinity/科学计数法", () => {
    const summary = sparklineSummary([Number.MAX_VALUE, Number.MAX_VALUE]);
    expect(summary).not.toMatch(/NaN|Infinity|e[+-]/i);
    expect(summary).toContain("最高 1000000000000000");
  });
});
