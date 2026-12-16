import { describe, expect, it } from "vitest";
import { pieceDropLabel } from "./piece-drop-hint";

describe("pieceDropLabel", () => {
  it("空赛道拖放时给出起始提示", () => {
    expect(pieceDropLabel(-1, false, 0)).toBe("放到赛道开头");
    expect(pieceDropLabel(-1, true, 0)).toBe("放到赛道开头");
  });

  it("损坏的命中下标按未命中处理，不误称插入模块", () => {
    for (const hitIndex of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(pieceDropLabel(hitIndex, false, 3)).toBe("接到赛道末尾");
      expect(pieceDropLabel(hitIndex, true, 3)).toBe("放到起点之前");
    }
  });

  it("超出模块列表的命中下标按未命中处理，不误称插入模块", () => {
    for (const hitIndex of [3, 4, 99]) {
      expect(pieceDropLabel(hitIndex, false, 3)).toBe("接到赛道末尾");
      expect(pieceDropLabel(hitIndex, true, 3)).toBe("放到起点之前");
    }
    expect(pieceDropLabel(2, false, 3)).toBe("插到这块之后");
    expect(pieceDropLabel(2, true, 3)).toBe("插到这块之前");
  });

  it("损坏的模块数量按空赛道处理，不误称接到末尾", () => {
    for (const pieceCount of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(pieceDropLabel(-1, false, pieceCount)).toBe("放到赛道开头");
      expect(pieceDropLabel(-1, true, pieceCount)).toBe("放到赛道开头");
    }
  });
});
