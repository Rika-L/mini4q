import { describe, expect, it } from "vitest";
import { parsePieceJumpIndex } from "./selection-jump";

describe("parsePieceJumpIndex", () => {
  it("把用户可见的 1 基编号转换成 0 基下标", () => {
    expect(parsePieceJumpIndex("1", 5)).toBe(0);
    expect(parsePieceJumpIndex("5", 5)).toBe(4);
  });

  it("空输入、非数字与越界编号都不跳转", () => {
    for (const draft of ["", "   ", "abc", "0", "-1", "6", "1.5", "NaN"]) {
      expect(parsePieceJumpIndex(draft, 5)).toBeNull();
    }
  });

  it("空赛道没有可跳转的下标，即使输入 1 也不跳转", () => {
    expect(parsePieceJumpIndex("1", 0)).toBeNull();
  });

  it("小数模块数只按完整模块计算，末位越界编号不跳转", () => {
    expect(parsePieceJumpIndex("2", 2.7)).toBe(1);
    expect(parsePieceJumpIndex("3", 2.7)).toBeNull();
  });
});
