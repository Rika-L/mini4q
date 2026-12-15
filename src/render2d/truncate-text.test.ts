import { describe, expect, it } from "vitest";
import { truncateToWidth } from "./truncate-text";

const measure = (text: string) => text.length * 10;

describe("truncateToWidth", () => {
  it("放得下时原样返回", () => {
    expect(truncateToWidth("赛道", 100, measure)).toBe("赛道");
  });

  it("非法宽度或无法测量时原样返回，不把标签截成省略号", () => {
    expect(truncateToWidth("赛道", Number.NaN, measure)).toBe("赛道");
    expect(truncateToWidth("赛道", -10, measure)).toBe("赛道");
    expect(truncateToWidth("赛道", 5, () => Number.NaN)).toBe("赛道");
  });

  it("文本类型损坏时回退为空串，不让截断抛 TypeError", () => {
    for (const bad of [null, undefined, 42, { text: "赛道" }]) {
      expect(truncateToWidth(bad as never, 100, measure)).toBe("");
    }
  });

  it("超宽时截断并加省略号", () => {
    expect(truncateToWidth("abcdefghij", 55, measure)).toBe("abcd…");
    expect(truncateToWidth("abcdefghij", 10, measure)).toBe("a…");
  });

  it("与逐字符暴力截断结果一致", () => {
    const text = "星轨杯霓虹回廊赛道导出说明文字";
    const brute = (limit: number) => {
      if (measure(text) <= limit) return text;
      let result = text;
      while (result.length > 1 && measure(`${result}…`) > limit) result = result.slice(0, -1);
      return result + "…";
    };
    for (const width of [5, 15, 40, 100, 200, 400]) {
      expect(truncateToWidth(text, width, measure)).toBe(brute(width));
    }
  });

  it("不把 emoji 的代理对截成半个", () => {
    const text = "赛道😀😀😀测试";
    for (const width of [25, 35, 45, 55, 65]) {
      const result = truncateToWidth(text, width, measure);
      expect(result).toMatch(/^[\s\S]*…$/);
      expect(result).not.toMatch(/[\uD800-\uDBFF]$/);
    }
  });

  it("切口正好在高代理之后时保留完整 emoji", () => {
    const text = "😀abcdefghij";
    const result = truncateToWidth(text, 20, measure);
    expect(result).toBe("😀…");
    expect(result).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it("原文本末尾的孤立高代理不会留在导出文案里", () => {
    const text = `abc${String.fromCharCode(0xd83d)}`;
    for (const width of [20, 50, 100]) {
      const result = truncateToWidth(text, width, measure);
      expect(result).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
    }
    expect(truncateToWidth(text, 100, measure)).toBe("abc");
    expect(truncateToWidth(text, 20, measure)).toBe("a…");
  });
});
