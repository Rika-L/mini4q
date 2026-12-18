import { describe, expect, it, vi } from "vitest";
import { formatDateTime, localDateTimeParts } from "./file-name";

describe("日期分量缓存", () => {
  it("同一时间戳重复解析只构造一次 Date", () => {
    const iso = "2026-12-18T10:30:00";
    const realDate = globalThis.Date;
    let constructed = 0;
    class CountingDate extends realDate {
      constructor() {
        super();
        constructed++;
      }
    }
    vi.stubGlobal("Date", CountingDate);
    try {
      localDateTimeParts(iso);
      const first = localDateTimeParts(iso);
      const second = localDateTimeParts(iso);
      expect(constructed).toBe(1);
      expect(second).toEqual(first);
      expect(second).toBe(first);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("非法日期与损坏输入仍返回 null，且不被缓存成误判", () => {
    for (const bad of ["not a date", "", null, 42, {}]) {
      expect(localDateTimeParts(bad as never)).toBeNull();
      expect(localDateTimeParts(bad as never)).toBeNull();
    }
  });

  it("格式化结果保持原样", () => {
    expect(formatDateTime("2026-12-08T18:30:00")).toBe("12-08 18:30");
    expect(formatDateTime("invalid")).toBe("");
  });
});
