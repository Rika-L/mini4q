import { describe, expect, it } from "vitest";
import { TRACKED_EVENT_TYPES } from "@/state/sim-freebody-store";
import { EVENT_LEGEND, eventColor, eventLabel } from "./event-legend";

describe("模拟器事件图例", () => {
  it("覆盖全部已跟踪事件类型且不重复", () => {
    const types = EVENT_LEGEND.map((item) => item.type);
    expect(new Set(types).size).toBe(types.length);
    for (const type of TRACKED_EVENT_TYPES) expect(types, type).toContain(type);
  });

  it("每个图例项都有颜色与中文标签", () => {
    for (const item of EVENT_LEGEND) {
      expect(item.color, item.type).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.label, item.type).toBeTruthy();
      expect(eventColor(item.type)).toBe(item.color);
      expect(eventLabel(item.type)).toBe(item.label);
    }
  });

  it("未登记类型返回 undefined", () => {
    expect(eventColor("__proto__")).toBeUndefined();
    expect(eventLabel("toString")).toBeUndefined();
  });
});
