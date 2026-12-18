import { describe, expect, it } from "vitest";
import { escapeCsvCell } from "./speed-export";

describe("escapeCsvCell 容忍非字符串单元格", () => {
  it("null/undefined/数字/对象按空单元格处理", () => {
    for (const value of [null, undefined, 42, Number.NaN, {}, true]) {
      expect(escapeCsvCell(value as never)).toBe("");
    }
  });

  it("恶意 toString 不会被正则触发", () => {
    const hostile = {
      toString() {
        throw new Error("should not be coerced");
      },
    };
    expect(() => escapeCsvCell(hostile as never)).not.toThrow();
    expect(escapeCsvCell(hostile as never)).toBe("");
  });

  it("合法字符串仍保持公式防护与转义口径", () => {
    expect(escapeCsvCell("=SUM(1+1)")).toBe("'=SUM(1+1)");
    expect(escapeCsvCell("wall,landing")).toBe('"wall,landing"');
  });
});
