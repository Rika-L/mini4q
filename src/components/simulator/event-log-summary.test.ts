import { describe, expect, it } from "vitest";
import { eventLogSummary } from "./event-log-summary";

describe("eventLogSummary", () => {
  it("把事件时间格式化为固定一位小数", () => {
    expect(eventLogSummary("wall", 1.25)).toBe("蹭墙@1.3s");
    expect(eventLogSummary("unknown", 3)).toBe("unknown@3.0s");
  });

  it("损坏时间按零显示，极大有限时间保持定点格式", () => {
    expect(eventLogSummary("landing", Number.NaN)).toBe("落地@0.0s");
    expect(eventLogSummary("landing", Number.MAX_VALUE)).toBe("落地@1000000000000000.0s");
  });
});
