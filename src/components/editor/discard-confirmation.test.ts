import { describe, expect, it } from "vitest";
import { needsDiscardConfirmation } from "./discard-confirmation";

describe("needsDiscardConfirmation", () => {
  it("干净赛道不打扰用户", () => {
    expect(needsDiscardConfirmation(false, 10)).toBe(false);
  });

  it("空赛道即使引用不同也没有可丢失内容", () => {
    expect(needsDiscardConfirmation(true, 0)).toBe(false);
  });

  it("有多块模块的未保存编辑需要确认", () => {
    expect(needsDiscardConfirmation(true, 2)).toBe(true);
    expect(needsDiscardConfirmation(true, 40)).toBe(true);
  });
});
