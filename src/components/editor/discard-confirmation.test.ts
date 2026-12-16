import { describe, expect, it } from "vitest";
import { needsDiscardConfirmation } from "./discard-confirmation";

describe("needsDiscardConfirmation", () => {
  it("干净赛道不打扰用户", () => {
    expect(needsDiscardConfirmation(false, 10)).toBe(false);
  });

  it("空赛道即使引用不同也没有可丢失内容", () => {
    expect(needsDiscardConfirmation(true, 0)).toBe(false);
  });

  it("单块模块的赛道被改名或改形时仍需确认，不能静默丢失编辑", () => {
    expect(needsDiscardConfirmation(true, 1)).toBe(true);
  });

  it("有多块模块的未保存编辑需要确认", () => {
    expect(needsDiscardConfirmation(true, 2)).toBe(true);
    expect(needsDiscardConfirmation(true, 40)).toBe(true);
  });

  it("载入当前已打开的赛道不会替换内容，即使有未保存编辑也不该提示丢弃", () => {
    expect(needsDiscardConfirmation(true, 5, true)).toBe(false);
    expect(needsDiscardConfirmation(true, 5, false)).toBe(true);
  });

  it("损坏的模块计数不会让丢弃确认误判为空赛道", () => {
    for (const pieceCount of [Number.NaN, Number.POSITIVE_INFINITY, undefined, null, "5"]) {
      expect(needsDiscardConfirmation(true, pieceCount as never)).toBe(true);
    }
  });

  it("负模块计数同样按未知数量处理，避免静默丢弃编辑", () => {
    for (const pieceCount of [-1, -3, -Number.MAX_VALUE]) {
      expect(needsDiscardConfirmation(true, pieceCount)).toBe(true);
    }
  });
});
