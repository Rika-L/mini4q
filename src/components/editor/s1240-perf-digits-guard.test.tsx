import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const perfState = {
  fps: 60,
  avgFrameMs: 16.666,
  p95FrameMs: 33.333,
  prepareMs: 5.5,
  drawMs: 6.5,
  avgDrawMs: 7.5,
  p95DrawMs: 8.5,
  drawCount: 10,
  faces: 1000,
  viewMode: "2d",
  metricsViewMode: "2d",
  rendererId: "jiangmen",
};

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useState: () => [true, () => undefined] as const,
  };
});

vi.mock("@/state/perf-store", () => ({
  usePerfStore: Object.assign(
    (selector: (state: typeof perfState) => unknown) => selector(perfState),
    { getState: () => perfState },
  ),
}));

import { formatPerfMs, PerfIndicator } from "./perf-indicator";

describe("PerfIndicator 位数守卫", () => {
  it("正常指标仍按一位小数显示", () => {
    const html = renderToStaticMarkup(createElement(PerfIndicator));
    expect(html).toContain("16.7 / 33.3 ms");
  });

  it("非法小数位不再抛 RangeError，回退到一位小数", () => {
    for (const digits of [Number.NaN, Number.POSITIVE_INFINITY, -1, 101, 1.5]) {
      expect(formatPerfMs(16.666, digits)).toBe("16.7");
    }
    expect(() => renderToStaticMarkup(createElement(PerfIndicator))).not.toThrow();
  });
});
