import { describe, expect, it } from "vitest";
import { speedHistoryCsv } from "./speed-export";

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

  it("空窗口只有表头", () => {
    expect(speedHistoryCsv([], [])).toBe("采样序号,车速(km/h),事件");
  });
});
