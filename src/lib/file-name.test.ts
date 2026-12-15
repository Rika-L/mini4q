import { describe, expect, it } from "vitest";
import { formatDateTime, localDateTimeParts, safeFileName, sanitizeTrackName, stripLoneSurrogates } from "./file-name";

describe("safeFileName", () => {
  it("替换操作系统不允许的字符", () => {
    expect(safeFileName('我的/赛道: "测试"?')).toBe("我的_赛道_ _测试_");
  });

  it("空名称回退为默认名", () => {
    expect(safeFileName("   ")).toBe("赛道");
    // 纯点号会被末尾裁剪清空，不能生成 "." 或 ".." 这类指向目录的文件名
    expect(safeFileName(".")).toBe("赛道");
    expect(safeFileName("..")).toBe("赛道");
  });

  it("去掉 Windows 会静默裁掉的末尾点与空格", () => {
    expect(safeFileName("赛道. ")).toBe("赛道");
    expect(safeFileName("赛道...")).toBe("赛道");
    expect(safeFileName("赛道 .")).toBe("赛道");
    expect(safeFileName(".隐藏文件")).toBe(".隐藏文件");
  });

  it("移除控制与零宽字符", () => {
    expect(safeFileName("赛道\n名\u200B称\t")).toBe("赛道名称");
  });

  it("避开 Windows 保留设备名（含带扩展名与大小写）", () => {
    for (const name of ["CON", "prn", "AUX", "nul", "COM1", "LPT9", "con.txt", "  CON  ", "CON .txt", "CON  .txt", "LPT9 .log"]) {
      expect(safeFileName(name)).toMatch(/^_/);
    }
    expect(safeFileName("CONSOLE")).toBe("CONSOLE");
    expect(safeFileName("COM0")).toBe("COM0");
  });
});

describe("formatDateTime", () => {
  it("按月日时分显示", () => {
    expect(formatDateTime("2026-12-08T18:30:00")).toBe("12-08 18:30");
  });

  it("无效日期返回空字符串", () => {
    expect(formatDateTime("not a date")).toBe("");
  });

  it("损坏的字符串输入安全降级，不让导入数据中断页面", () => {
    for (const bad of [null, undefined, 42, {}] as unknown as string[]) {
      expect(stripLoneSurrogates(bad)).toBe("");
      expect(sanitizeTrackName(bad)).toBe("");
      expect(safeFileName(bad)).toBe("赛道");
      expect(localDateTimeParts(bad)).toBeNull();
      expect(formatDateTime(bad)).toBe("");
    }
  });

  it("本地时间分量与显示口径一致", () => {
    const parts = localDateTimeParts("2026-12-08T18:30:00");
    expect(parts).toEqual({ year: 2026, month: 12, day: 8, hours: 18, minutes: 30 });
    expect(localDateTimeParts("not a date")).toBeNull();
  });
});

describe("赛道名称清理", () => {
  it("移除换行与零宽字符", () => {
    expect(sanitizeTrackName("赛道\n第二行")).toBe("赛道第二行");
    expect(sanitizeTrackName("名\u200B称\t")).toBe("名称");
  });

  it("保留正常名称", () => {
    expect(sanitizeTrackName("  星轨杯 · 霓虹回廊  ")).toBe("星轨杯 · 霓虹回廊");
  });

  it("超长名称截断到 schema 上限 40 字", () => {
    expect(sanitizeTrackName("长".repeat(50))).toBe("长".repeat(40));
  });

  it("截断不拆散 emoji 代理对", () => {
    const result = sanitizeTrackName("长".repeat(39) + "😀测试");
    expect(result).toHaveLength(39);
    expect(result).toBe("长".repeat(39));
  });

  it("移除孤立代理项但保留完整 emoji", () => {
    expect(sanitizeTrackName("赛\uD800道")).toBe("赛道");
    expect(sanitizeTrackName("赛\uDC00道")).toBe("赛道");
    expect(sanitizeTrackName("赛道😀")).toBe("赛道😀");
    expect(safeFileName("赛\uD800道")).toBe("赛道");
  });
});
