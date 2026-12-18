import { describe, expect, it } from "vitest";
import { eventLogSummary } from "./event-log-summary";

describe("eventLogSummary 容忍损坏事件类型", () => {
  it("已知事件保持原有中文标签与时间格式", () => {
    expect(eventLogSummary("wall", 1.25)).toBe("蹭墙@1.3s");
    expect(eventLogSummary("offtrack", 0)).toBe("飞出@0.0s");
  });

  it("非字符串类型回退为占位文案而不是打印 undefined/NaN", () => {
    for (const type of [undefined, null, 42, Number.NaN, {}, []]) {
      expect(eventLogSummary(type as never, 2)).toBe("未知事件@2.0s");
    }
  });

  it("未知类型清洗控制字符并限长，保持单行日志", () => {
    const summary = eventLogSummary("自定义\n事件\t\r\u200b", 3);
    expect(summary).toBe("自定义事件@3.0s");
    expect(eventLogSummary("x".repeat(100), 1)).toBe(`${"x".repeat(40)}@1.0s`);
  });
});
