import { describe, expect, it } from "vitest";
import { escapeCsvCell, speedCsvFileName, speedHistoryCsv } from "./speed-export";

describe("speedCsvFileName", () => {
  it("带赛道名以便区分不同赛道的导出", () => {
    expect(speedCsvFileName("星轨杯")).toBe("星轨杯 · 速度曲线.csv");
    expect(speedCsvFileName("赛道A")).not.toBe(speedCsvFileName("赛道B"));
  });

  it("赛道名中的非法字符会按文件名规则清理", () => {
    expect(speedCsvFileName("A/B:C")).toBe("A_B_C · 速度曲线.csv");
  });

  it("赛道名类型损坏时回退到默认文件名，不让导出抛 TypeError", () => {
    for (const bad of [null, undefined, 42, { name: "赛道" }]) {
      expect(() => speedCsvFileName(bad as never)).not.toThrow();
      expect(speedCsvFileName(bad as never)).toBe("赛道 · 速度曲线.csv");
    }
  });
});

describe("speedHistoryCsv", () => {
  it("输出表头并逐采样写出车速与事件", () => {
    const csv = speedHistoryCsv([10, 20, 30], [{ index: 1, type: "wall" }]);
    expect(csv.split("\r\n")).toEqual([
      "采样序号,车速(km/h),事件",
      "0,10.00,",
      "1,20.00,wall",
      "2,30.00,",
    ]);
  });

  it("同一采样上的多个事件用竖线连接", () => {
    const csv = speedHistoryCsv([5], [{ index: 0, type: "wall" }, { index: 0, type: "landing" }]);
    expect(csv.split("\r\n")[1]).toBe("0,5.00,wall|landing");
  });

  it("忽略越界标记，非有限采样留空", () => {
    const csv = speedHistoryCsv([Number.NaN], [{ index: 1, type: "offtrack" }, { index: -1, type: "wall" }]);
    expect(csv.split("\r\n")[1]).toBe("0,,");
  });

  it("treats negative speed samples as invalid, matching the speed history guard", () => {
    const csv = speedHistoryCsv([-5, 0, 10], []);
    expect(csv.split("\r\n")).toEqual([
      "采样序号,车速(km/h),事件",
      "0,,",
      "1,,",
      "2,10.00,",
    ]);
  });

  it("空窗口只有表头", () => {
    expect(speedHistoryCsv([], [])).toBe("采样序号,车速(km/h),事件");
  });

  it("CSV 单元格转义逗号、引号与换行", () => {
    expect(escapeCsvCell("wall,landing")).toBe('"wall,landing"');
    expect(escapeCsvCell('a"b')).toBe('"a""b"');
    expect(escapeCsvCell("a\r\nb")).toBe('"a\r\nb"');
  });

  it("CSV 单元格阻止首字符被当成公式", () => {
    expect(escapeCsvCell("=SUM(1+1)")).toBe("'=SUM(1+1)");
    expect(escapeCsvCell("@外部链接")).toBe("'@外部链接");
    expect(escapeCsvCell("=cmd,x")).toBe('"\'=cmd,x"');
    expect(escapeCsvCell("  =SUM(1+1)")).toBe("'  =SUM(1+1)");
    expect(escapeCsvCell("\t@外部链接")).toBe("'\t@外部链接");
  });

  it("前导 Unicode 格式字符后的公式也被中和，普通文本不受影响", () => {
    for (const prefix of ["\u200B", "\u2060", "\uFEFF", "\u200E"]) {
      const value = `${prefix}=SUM(1+1)`;
      expect(escapeCsvCell(value)).toBe(`'${value}`);
    }
    expect(escapeCsvCell("\u200B普通文本")).toBe("\u200B普通文本");
  });

  it("前导控制字符后的公式也被中和，避免表格软件忽略控制字符后执行公式", () => {
    for (const prefix of ["\u0000", "\u0001", "\u001F", "\u0085"]) {
      const value = `${prefix}=SUM(1+1)`;
      expect(escapeCsvCell(value)).toBe(`'${value}`);
    }
  });

  it("事件类型中的逗号不会破坏导出的列结构", () => {
    const csv = speedHistoryCsv([5], [{ index: 0, type: "wall,landing" as never }]);
    expect(csv.split("\r\n")[1]).toBe('0,5.00,"wall,landing"');
  });

  it("事件类型里的竖线被替换，不与事件连接符混淆", () => {
    const csv = speedHistoryCsv([5], [{ index: 0, type: "wall|landing" as never }]);
    expect(csv.split("\r\n")[1]).toBe("0,5.00,wall/landing");
  });

  it("持久化数据里的非字符串事件类型被忽略，不抛错", () => {
    const csv = speedHistoryCsv([5], [{ index: 0, type: 42 as never }]);
    expect(csv.split("\r\n")[1]).toBe("0,5.00,");
  });

  it("持久化数据里的空标记项被忽略，不中断整张 CSV", () => {
    const csv = speedHistoryCsv([5, 10], [null as never, { index: 1, type: "wall" }, undefined as never]);
    expect(csv.split("\r\n")).toEqual([
      "采样序号,车速(km/h),事件",
      "0,5.00,",
      "1,10.00,wall",
    ]);
  });

  it("采样与标记容器本身被写坏时不抛错", () => {
    expect(speedHistoryCsv(42 as never, [])).toBe("采样序号,车速(km/h),事件");
    expect(speedHistoryCsv([], 42 as never)).toBe("采样序号,车速(km/h),事件");
    expect(speedHistoryCsv(null as never, [null as never])).toBe("采样序号,车速(km/h),事件");
  });
});
