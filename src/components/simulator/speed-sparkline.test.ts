import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SpeedSparkline } from "./freebody-controls";
import { averageSpeedKmh, countFiniteSamples, formatAverageSpeed, formatMetric, markerSparklinePoint, MIN_SPARKLINE_SAMPLES, peakSpeed, safeSpeedSamples, sparklinePath, sparklinePoint, sparklineScale, sparklineSummary, SPARKLINE_MIN_MAX, speedTrend, windowAverage } from "./speed-sparkline";

describe("SpeedSparkline", () => {
  it("持久化数据里的空标记不会让曲线渲染抛错", () => {
    const samples = [10, 20, 30];
    const markers = [null, { index: 1, type: "wall" }, undefined] as never;
    expect(() => renderToStaticMarkup(SpeedSparkline({ samples, markers }))).not.toThrow();
    const html = renderToStaticMarkup(SpeedSparkline({ samples, markers }));
    expect(html).toContain("#2563eb");
  });

  it("标记容器损坏时不让控制面板渲染抛错", () => {
    const samples = [10, 20, 30];
    expect(() => renderToStaticMarkup(SpeedSparkline({ samples, markers: 42 as never }))).not.toThrow();
    const html = renderToStaticMarkup(SpeedSparkline({ samples, markers: null as never }));
    expect(html).toContain("<path");
    expect(html).not.toContain("<circle");
  });

  it("单个有效采样也绘制事件标记，不因曲线不足以连线而隐藏事件", () => {
    const html = renderToStaticMarkup(SpeedSparkline({ samples: [30], markers: [{ index: 0, type: "wall" }] }));
    expect(html).toContain("<circle");
    expect(html).toContain("#2563eb");
  });

  it("采样容器损坏时降级为空曲线，不让控制面板渲染失败", () => {
    expect(() => renderToStaticMarkup(SpeedSparkline({ samples: 42 as never, markers: [] }))).not.toThrow();
    const html = renderToStaticMarkup(SpeedSparkline({ samples: null as never, markers: [] }));
    expect(html).toContain("速度曲线采样中");
    expect(html).not.toContain("<path");
  });
});

describe("safeSpeedSamples", () => {
  it("数组原样返回，非数组或缺失按空窗口处理", () => {
    const samples = [1, Number.NaN, 2];
    expect(safeSpeedSamples(samples)).toBe(samples);
    expect(safeSpeedSamples(null)).toEqual([]);
    expect(safeSpeedSamples(undefined)).toEqual([]);
    expect(safeSpeedSamples({ length: 2 } as never)).toEqual([]);
  });
});

describe("peakSpeed / windowAverage 坏容器", () => {
  it("非数组采样按空窗口处理，不让 HUD 汇总抛 TypeError", () => {
    for (const bad of [null, undefined, 42, {}, { length: 2 }]) {
      expect(() => peakSpeed(bad as never)).not.toThrow();
      expect(() => windowAverage(bad as never)).not.toThrow();
      expect(() => countFiniteSamples(bad as never)).not.toThrow();
      expect(() => speedTrend(bad as never)).not.toThrow();
      expect(peakSpeed(bad as never)).toBe(0);
      expect(windowAverage(bad as never)).toBe(0);
      expect(countFiniteSamples(bad as never)).toBe(0);
      expect(speedTrend(bad as never)).toBe("持平");
    }
  });
});

describe("speed sparkline helpers", () => {
  it("keeps a minimum axis range at low speed and grows for fast samples", () => {
    expect(sparklineScale([1, 2], 320).max).toBe(SPARKLINE_MIN_MAX);
    expect(sparklineScale([1, 42], 320).max).toBe(42);
  });

  it("shares one scale between the path and event markers", () => {
    const samples = [10, 30, 20];
    const scale = sparklineScale(samples, 320);
    const path = sparklinePath(samples, 320, 32, scale);
    const point = sparklinePoint(2, samples[2]!, 32, scale.max, scale.step);
    expect(path).toBe("M0.0 21.0 L160.0 1.0 L320.0 11.0");
    expect(point.x).toBe(320);
    expect(point.y).toBeCloseTo(11, 6);
  });

  it("ignores negative samples when reporting the window peak", () => {
    expect(peakSpeed([])).toBe(0);
    expect(peakSpeed([-5, 12, 7])).toBe(12);
    expect(MIN_SPARKLINE_SAMPLES).toBe(2);
  });

  it("skips negative samples in the plot path, summary counts, and trend", () => {
    const samples = [-5, 10, -20, 30];
    const scale = sparklineScale(samples, 320);
    const path = sparklinePath(samples, 320, 32, scale);
    expect(path).toBe("M106.7 21.0 M320.0 1.0");
    expect(countFiniteSamples(samples)).toBe(2);
    expect(windowAverage(samples)).toBe(20);
    expect(speedTrend(samples)).toBe("上升");
    const summary = sparklineSummary(samples);
    expect(summary).toContain("2 个采样");
    expect(summary).not.toContain("-5");
  });

  it("ignores non-finite samples when computing the scale and peak", () => {
    const scale = sparklineScale([Number.NaN, 42, Number.POSITIVE_INFINITY], 320);
    expect(scale.max).toBe(42);
    expect(peakSpeed([Number.NaN, 12, Number.POSITIVE_INFINITY])).toBe(12);
  });

  it("uses a finite zero step for empty or single-sample windows", () => {
    expect(sparklineScale([], 320).step).toBe(0);
    expect(sparklineScale([42], 320).step).toBe(0);
    expect(sparklineScale([], 320).maxIndex).toBe(0);
  });

  it("非有限或负宽度不会产生 NaN/负的横向步进", () => {
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, -100]) {
      const scale = sparklineScale([10, 20], width);
      expect(Number.isFinite(scale.step)).toBe(true);
      expect(scale.step).toBeGreaterThanOrEqual(0);
    }
  });

  it("clamps plotted values inside the viewBox height", () => {
    expect(sparklinePoint(0, -10, 32, 20, 10).y).toBe(31);
    expect(sparklinePoint(0, 100, 32, 20, 10).y).toBe(1);
    expect(sparklinePoint(0, Number.NaN, 32, 20, 10).y).toBe(31);
  });

  it("路径跳过非有限采样并在缺口后重新起笔，不画伪装成 0 速度的折线", () => {
    const samples = [10, Number.NaN, 30, Number.POSITIVE_INFINITY, 20];
    const path = sparklinePath(samples, 320, 32, sparklineScale(samples, 320));
    // 只看结构：有限段各自独立起笔，NaN/Infinity 不产生任何坐标点。
    const movetoCount = (path.match(/M/g) ?? []).length;
    expect(movetoCount).toBe(3);
    expect(path).not.toContain("NaN");
    expect(path).not.toContain("Infinity");
    // 连续的有限采样仍连成一条线（单点起笔 + 两个 L）。
    const continuous = sparklinePath([10, 20, 30], 320, 32, sparklineScale([10, 20, 30], 320));
    expect((continuous.match(/M/g) ?? []).length).toBe(1);
    expect((continuous.match(/L/g) ?? []).length).toBe(2);
  });

  it("非有限索引与量程不会产生 NaN 坐标", () => {
    for (const index of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const point = sparklinePoint(index, 10, 32, 20, 10);
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
    const badMax = sparklinePoint(1, 10, 32, Number.NaN, 10);
    expect(Number.isFinite(badMax.x)).toBe(true);
    expect(Number.isFinite(badMax.y)).toBe(true);
  });

  it("非有限横向步进不会产生 NaN 坐标", () => {
    for (const step of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const point = sparklinePoint(2, 10, 32, 20, step);
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
  });
});

describe("averageSpeedKmh", () => {
  it("把米每秒换算为千米每小时", () => {
    expect(averageSpeedKmh(100, 10)).toBe(36);
    expect(averageSpeedKmh(50, 20)).toBe(9);
  });

  it("里程或时长非法时返回 0", () => {
    expect(averageSpeedKmh(10, 0)).toBe(0);
    expect(averageSpeedKmh(10, -1)).toBe(0);
    expect(averageSpeedKmh(-1, 10)).toBe(0);
    expect(averageSpeedKmh(Number.NaN, 10)).toBe(0);
    expect(averageSpeedKmh(10, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("有限输入换算溢出时返回 0，不显示无穷速度", () => {
    expect(averageSpeedKmh(Number.MAX_VALUE, 1e-300)).toBe(0);
    expect(formatAverageSpeed(Number.MAX_VALUE, 1e-300)).toBe("0.0");
  });
});

describe("formatMetric", () => {
  it("按小数位格式化有限值", () => {
    expect(formatMetric(12.34, 1)).toBe("12.3");
    expect(formatMetric(12, 2)).toBe("12.00");
  });

  it("非有限值回退到占位符", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatMetric(value, 1)).toBe("—");
      expect(formatMetric(value, 1, "0.0")).toBe("0.0");
    }
  });

  it("非法小数位回退到 1 位，不抛 RangeError", () => {
    expect(formatMetric(12.34, Number.NaN)).toBe("12.3");
    expect(formatMetric(12.34, -1)).toBe("12.3");
  });
});

describe("formatAverageSpeed", () => {
  it("有效里程与时长按一位小数显示", () => {
    expect(formatAverageSpeed(100, 10)).toBe("36.0");
  });

  it("未开始行驶时显示 0.0 而非破折号", () => {
    expect(formatAverageSpeed(0, 0)).toBe("0.0");
    expect(formatAverageSpeed(0, 12)).toBe("0.0");
    expect(formatAverageSpeed(Number.NaN, 5)).toBe("0.0");
  });

  it("非法小数位回退到 1 位", () => {
    expect(formatAverageSpeed(100, 10, -1)).toBe("36.0");
  });

  it("极大但有限的速度保持定点格式，不在 HUD 上显示科学计数法", () => {
    const caption = formatAverageSpeed(1e21, 1);
    expect(caption).not.toMatch(/e[+-]/i);
    expect(caption).toMatch(/^\d+\.0$/);
  });
});

describe("windowAverage", () => {
  it("计算有限采样的算术平均", () => {
    expect(windowAverage([10, 20, 30])).toBe(20);
    expect(windowAverage([])).toBe(0);
  });

  it("忽略非有限采样", () => {
    expect(windowAverage([10, Number.NaN, 30, Number.POSITIVE_INFINITY])).toBe(20);
    expect(windowAverage([Number.NaN])).toBe(0);
  });

  it("有限但极大的采样求和不溢出为无穷均值", () => {
    expect(windowAverage([Number.MAX_VALUE, Number.MAX_VALUE])).toBe(Number.MAX_VALUE);
  });
});

describe("countFiniteSamples", () => {
  it("只数有限采样，暂停期空值不计入", () => {
    expect(countFiniteSamples([10, Number.NaN, 30])).toBe(2);
    expect(countFiniteSamples([])).toBe(0);
    expect(countFiniteSamples([Number.NaN])).toBe(0);
  });
});

describe("markerSparklinePoint", () => {
  const scale = sparklineScale([10, 20, 30], 320);
  const colorOf = (type: string) => ({ wall: "#2563eb" } as Record<string, string>)[type];

  it("有效索引与采样返回坐标和颜色", () => {
    expect(markerSparklinePoint(1, [10, 20, 30], 32, scale, colorOf, "wall")).toMatchObject({ x: 160, color: "#2563eb" });
  });

  it("索引越界、非整数或非有限时返回 null", () => {
    expect(markerSparklinePoint(-1, [10, 20], 32, scale, colorOf, "wall")).toBeNull();
    expect(markerSparklinePoint(2, [10, 20], 32, scale, colorOf, "wall")).toBeNull();
    expect(markerSparklinePoint(0.5, [10, 20], 32, scale, colorOf, "wall")).toBeNull();
    expect(markerSparklinePoint(Number.NaN, [10, 20], 32, scale, colorOf, "wall")).toBeNull();
  });

  it("采样值为空或颜色未知时不绘制，避免伪装成 0 速度事件", () => {
    expect(markerSparklinePoint(1, [10, Number.NaN], 32, scale, colorOf, "wall")).toBeNull();
    expect(markerSparklinePoint(1, [10, 20], 32, scale, colorOf, "unknown")).toBeNull();
  });
});

describe("sparklineSummary", () => {
  it("损坏的采样容器按空窗口给出摘要而不抛错", () => {
    for (const bad of [null, undefined, 42, {}, { length: 2 }]) {
      expect(() => sparklineSummary(bad as never)).not.toThrow();
      expect(sparklineSummary(bad as never)).toContain("暂无采样");
    }
  });

  it("空采样给出占位摘要", () => {
    expect(sparklineSummary([])).toContain("暂无采样");
  });

  it("摘要包含采样数、峰值与均值", () => {
    const summary = sparklineSummary([10, 20, 30]);
    expect(summary).toContain("3 个采样");
    expect(summary).toContain("最高 30");
    expect(summary).toContain("平均 20");
  });

  it("只统计有效采样，暂停期空值不计入采样数", () => {
    expect(sparklineSummary([10, Number.NaN, 30])).toContain("2 个采样");
    expect(sparklineSummary([Number.NaN, Number.POSITIVE_INFINITY])).toContain("暂无采样");
  });

  it("摘要包含整体趋势", () => {
    expect(sparklineSummary([10, 20, 30])).toContain("整体上升");
    expect(sparklineSummary([30, 20, 10])).toContain("整体下降");
    expect(sparklineSummary([20, 21, 20])).toContain("整体持平");
  });

  it("极大有限采样在无障碍摘要中保持定点格式，不出现科学计数法", () => {
    const summary = sparklineSummary([Number.MAX_VALUE, Number.MAX_VALUE]);
    expect(summary).not.toMatch(/e[+-]/i);
    expect(summary).toMatch(/最高 \d+/);
    expect(summary).toMatch(/平均 \d+/);
  });
});

describe("speedTrend", () => {
  it("比较窗口前后两半的均值", () => {
    expect(speedTrend([1, 2, 30, 40])).toBe("上升");
    expect(speedTrend([40, 30, 2, 1])).toBe("下降");
    expect(speedTrend([10, 10, 10, 10])).toBe("持平");
  });

  it("采样不足或非有限值不误报趋势", () => {
    expect(speedTrend([])).toBe("持平");
    expect(speedTrend([10])).toBe("持平");
    expect(speedTrend([10, Number.NaN, 10, Number.POSITIVE_INFINITY])).toBe("持平");
  });

  it("只有一侧存在有效采样时不误报上升或下降", () => {
    // 长度足够，但只有后半有一个有效采样，无法比较两段均值。
    expect(speedTrend([Number.NaN, Number.NaN, 50, Number.NaN])).toBe("持平");
    expect(speedTrend([Number.NaN, 50, Number.NaN, Number.NaN])).toBe("持平");
  });

  it("奇数长度与半窗内非有限值沿用窗口均速口径", () => {
    // 前窗三个有限采样均速 10，后窗两个有限采样均速 30；中值 NaN 被忽略
    expect(speedTrend([10, 10, 10, Number.NaN, 30, 30])).toBe("上升");
    // 反向：前窗高速、后窗低速
    expect(speedTrend([30, 30, 30, Number.NaN, 10, 10])).toBe("下降");
    // 前半全是非法值视为 0，后半接近 0 仍持平
    expect(speedTrend([Number.NaN, Number.NaN, 0.5])).toBe("持平");
  });

  it("极大采样让半窗求和溢出时趋势仍按真实均值判断", () => {
    const max = Number.MAX_VALUE;
    // 前半 [MAX, MAX]，后半 [0.9MAX, 0.9MAX]：两段求和均溢出为 Infinity，
    // 但真实均值后半更小，应判为下降而不是 NaN 导致的持平。
    expect(speedTrend([max, max, max * 0.9, max * 0.9])).toBe("下降");
    expect(speedTrend([max * 0.9, max * 0.9, max, max])).toBe("上升");
  });
});
