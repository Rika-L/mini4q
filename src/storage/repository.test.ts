import { describe, expect, it } from "vitest";
import { formatBytes, sortByNewest, type SavedTrackMeta } from "./repository";

const meta = (id: string, updatedAt: string): SavedTrackMeta => ({ id, name: id, updatedAt });

describe("赛道列表排序", () => {
  it("按更新时间从新到旧排列，且不修改原数组", () => {
    const items = [meta("旧", "2026-12-01T00:00:00Z"), meta("新", "2026-12-03T00:00:00Z"), meta("中", "2026-12-02T00:00:00Z")];
    const sorted = sortByNewest(items);
    expect(sorted.map((item) => item.id)).toEqual(["新", "中", "旧"]);
    expect(items.map((item) => item.id)).toEqual(["旧", "新", "中"]);
  });

  it("时间戳相同时保持原顺序（稳定排序）", () => {
    const same = "2026-12-01T00:00:00Z";
    const items = [meta("a", same), meta("b", same), meta("c", same)];
    expect(sortByNewest(items).map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("混合相同时间戳时，相同时间的条目保持输入顺序", () => {
    const old = "2026-12-01T00:00:00Z";
    const items = [meta("a", old), meta("新", "2026-12-05T00:00:00Z"), meta("b", old)];
    expect(sortByNewest(items).map((item) => item.id)).toEqual(["新", "a", "b"]);
  });

  it("空数组与单项数组保持不变", () => {
    expect(sortByNewest([])).toEqual([]);
    const one = [meta("a", "2026-12-01T00:00:00Z")];
    expect(sortByNewest(one)).toEqual(one);
  });

  it("非法时间按最早处理并保持原始顺序", () => {
    const valid = meta("新", "2026-12-03T00:00:00Z");
    const items = [
      meta("非法1", "not-a-date"),
      valid,
      meta("非法2", Number.NaN.toString()),
      meta("较早", "2026-12-01T00:00:00Z"),
    ];
    expect(sortByNewest(items).map((item) => item.id)).toEqual(["新", "较早", "非法1", "非法2"]);
  });

  it("列表混入损坏条目时安全跳过而不中断排序", () => {
    const valid = meta("有效", "2026-12-03T00:00:00Z");
    const badTime = meta("坏时间", "not-a-date");
    const items = [null, valid, undefined, 42, badTime] as never[];
    expect(() => sortByNewest(items)).not.toThrow();
    expect(sortByNewest(items).map((item) => item.id)).toEqual(["有效", "坏时间"]);
  });
});

describe("文件大小格式化", () => {
  it("按 B / KB / MB 分档并保留一位小数", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
  });

  it("GB 级容量显示为 GB，避免上千 MB 挤占界面", () => {
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.0 GB");
    expect(formatBytes(1536 * 1024 * 1024)).toBe("1.5 GB");
  });

  it("TB/PB/EB 级容量继续分档，极大值也不输出科学计数法", () => {
    expect(formatBytes(1024 ** 4)).toBe("1.0 TB");
    expect(formatBytes(1024 ** 5)).toBe("1.0 PB");
    expect(formatBytes(1024 ** 6)).toBe("1.0 EB");
    expect(formatBytes(Number.MAX_VALUE)).toMatch(/^\d+\.\d EB$/);
  });

  it("非法或负数字节统一显示为 0 B", () => {
    expect(formatBytes(-1)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("0 B");
  });

  it("字节数取整显示，避免出现小数 B", () => {
    expect(formatBytes(0.4)).toBe("0 B");
    expect(formatBytes(0.5)).toBe("1 B");
    expect(formatBytes(12.7)).toBe("13 B");
    expect(formatBytes(1023.6)).toBe("1024 B");
  });

  it("四舍五入进位到 1024 时提升显示单位，避免出现 1024.0 KB", () => {
    expect(formatBytes(1024 * 1024 - 1)).toBe("1.0 MB");
    expect(formatBytes(1024 ** 3 - 1)).toBe("1.0 GB");
    expect(formatBytes(1024 ** 4 - 1)).toBe("1.0 TB");
  });
});
