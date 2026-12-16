import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const perfState = {
  fps: 0,
  avgFrameMs: 0,
  p95FrameMs: 0,
  prepareMs: 0,
  drawMs: 0,
  avgDrawMs: 0,
  p95DrawMs: 0,
  drawCount: 0,
  faces: 0,
  viewMode: "toString",
  metricsViewMode: "toString",
  rendererId: "constructor",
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

import { PerfIndicator } from "./perf-indicator";

describe("PerfIndicator", () => {
  it("未知视图与渲染器标识回退占位符，不渲染原型链上的函数文本", () => {
    Object.assign(perfState, {
      fps: 0,
      avgFrameMs: 0,
      p95FrameMs: 0,
      drawCount: 0,
      faces: 0,
    });
    const html = renderToStaticMarkup(createElement(PerfIndicator));
    // 未登记的标识应作为普通文本原样显示；对象字面量查表目前会拿到
    // Object.prototype.toString / constructor，被 React 当成非法子节点丢弃。
    expect(html).toContain("toString");
    expect(html).toContain("constructor");
  });

  it("损坏的指标不渲染 NaN/Infinity，极大有限值保持定点格式", () => {
    Object.assign(perfState, {
      fps: Number.NaN,
      avgFrameMs: Number.POSITIVE_INFINITY,
      p95FrameMs: Number.NEGATIVE_INFINITY,
      prepareMs: Number.MAX_VALUE,
      drawMs: Number.NaN,
      avgDrawMs: Number.MAX_VALUE,
      p95DrawMs: Number.POSITIVE_INFINITY,
      drawCount: 4,
      faces: Number.MAX_VALUE,
      viewMode: "2d",
      metricsViewMode: "2d",
      rendererId: "jiangmen",
    });
    let html = "";
    expect(() => { html = renderToStaticMarkup(createElement(PerfIndicator)); }).not.toThrow();
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
    const numeric = [...html.matchAll(/>(\d[^<]*)</g)].map((match) => match[1]);
    expect(numeric.join(" ")).not.toMatch(/\d+e[+-]/i);
  });
});
