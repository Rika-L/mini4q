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
    const html = renderToStaticMarkup(createElement(PerfIndicator));
    // 未登记的标识应作为普通文本原样显示；对象字面量查表目前会拿到
    // Object.prototype.toString / constructor，被 React 当成非法子节点丢弃。
    expect(html).toContain("toString");
    expect(html).toContain("constructor");
  });
});
