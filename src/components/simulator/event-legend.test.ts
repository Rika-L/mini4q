import { describe, expect, it } from "vitest";
import { TRACKED_EVENT_TYPES } from "@/state/sim-freebody-store";
import { EVENT_LEGEND, eventColor, eventLabel, formatRecentEvents } from "./event-legend";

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

describe("formatRecentEvents", () => {
  it("跳过空项，按倒序输出最近事件", () => {
    const events = [null, { t: 1.25, type: "wall" }, undefined, { t: 2.5, type: "landing" }] as never;
    expect(formatRecentEvents(events)).toEqual(["落地@2.5s", "蹭墙@1.3s"]);
  });

  it("非法时间与未知类型回退而不是抛错", () => {
    const events = [{ t: Number.NaN, type: "landing" }, { t: 3, type: "unknown" }] as never;
    expect(formatRecentEvents(events)).toEqual(["unknown@3.0s", "落地@0.0s"]);
  });

  it("极大有限时间保持定点格式，不输出科学计数法", () => {
    const events = [{ t: Number.MAX_VALUE, type: "wall" }] as never;
    const [line] = formatRecentEvents(events);
    expect(line).toContain("@");
    expect(line).not.toMatch(/e[+-]/i);
    expect(line).toMatch(/@\d+\.0s$/);
  });

  it("持久化数据中的数组本身损坏时不读取属性，也不渲染坏项", () => {
    expect(formatRecentEvents(42 as never, 3)).toEqual([]);
    expect(formatRecentEvents(null as never, 3)).toEqual([]);
  });

  it("无限上限表示显示全部事件，而不是一个都不显示", () => {
    const events = [{ t: 1, type: "wall" }, { t: 2, type: "landing" }] as never;
    expect(formatRecentEvents(events, Number.POSITIVE_INFINITY)).toEqual(["落地@2.0s", "蹭墙@1.0s"]);
  });
});
