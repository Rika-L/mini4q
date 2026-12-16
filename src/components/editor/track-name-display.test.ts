import { describe, expect, it } from "vitest";
import { trackNameDisplay } from "./track-name-display";

describe("trackNameDisplay", () => {
  it("普通名称原样显示", () => {
    expect(trackNameDisplay("星轨 Speedway")).toBe("星轨 Speedway");
  });

  it("沿用保存校验的清洗规则，不显示换行、零宽字符或超长名称", () => {
    expect(trackNameDisplay("测试\n赛道\u200b\t")).toBe("测试赛道");
    expect(trackNameDisplay("长".repeat(50))).toBe("长".repeat(40));
  });

  it("损坏的名称回退到占位文案", () => {
    for (const name of [null, undefined, 42, {}, [], "   \u200b "]) {
      expect(trackNameDisplay(name as never)).toBe("未命名赛道");
    }
  });
});
