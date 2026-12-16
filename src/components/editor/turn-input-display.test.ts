import { describe, expect, it } from "vitest";
import { formatTurnInput } from "./turn-input-display";

describe("formatTurnInput", () => {
  it("普通转角按整数显示", () => {
    expect(formatTurnInput(0)).toBe("0");
    expect(formatTurnInput(15)).toBe("15");
    expect(formatTurnInput(-7.5)).toBe("-7");
  });

  it("编辑器历史里的多圈转角按归一化角度显示，避免与详情行冲突", () => {
    expect(formatTurnInput(360)).toBe("0");
    expect(formatTurnInput(-360)).toBe("0");
    expect(formatTurnInput(450)).toBe("90");
    expect(formatTurnInput(-450)).toBe("-90");
  });

  it("损坏转角回退为 0", () => {
    for (const turn of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatTurnInput(turn)).toBe("0");
    }
  });
});
