import { describe, expect, it } from "vitest";
import { imageCaption } from "./save-image-caption";

const stats = { pieceCount: 5, totalLength: 12.345, footprint: { w: 800, h: 600 } };

describe("imageCaption", () => {
  it("包含名称、模块数、总长与场地尺寸", () => {
    expect(imageCaption("测试赛道", stats)).toBe("测试赛道 · 5 个模块 · 总长 12.35 m · 场地 8.00 × 6.00 m");
  });

  it("非法统计值回退为 0 而不是 NaN", () => {
    const caption = imageCaption("赛道", { ...stats, totalLength: Number.NaN, footprint: { w: Number.POSITIVE_INFINITY, h: 600 } });
    expect(caption).not.toContain("NaN");
    expect(caption).not.toContain("Infinity");
    expect(caption).toContain("总长 0.00 m");
    expect(caption).toContain("场地 0.00 × 6.00 m");
  });

  it("非法模块数回退为 0", () => {
    for (const count of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const caption = imageCaption("赛道", { ...stats, pieceCount: count });
      expect(caption).not.toContain("NaN");
      expect(caption).toContain("0 个模块");
    }
    expect(imageCaption("赛道", { ...stats, pieceCount: 2.7 })).toContain("3 个模块");
  });

  it("负模块数按未知值处理，为导出图注显示占位符", () => {
    const caption = imageCaption("赛道", { ...stats, pieceCount: -3 });
    expect(caption).toContain("— 个模块");
    expect(caption).not.toContain("-3 个模块");
  });

  it("负长度与负占地回退为 0，不出现负的统计值", () => {
    const caption = imageCaption("赛道", { ...stats, totalLength: -3, footprint: { w: -800, h: 600 } });
    expect(caption).toContain("总长 0.00 m");
    expect(caption).toContain("场地 0.00 × 6.00 m");
    expect(caption).not.toContain("-");
  });

  it("极大模块数也保持定点格式，不出现科学计数法", () => {
    const caption = imageCaption("赛道", { ...stats, pieceCount: 1e21 });
    expect(caption).not.toMatch(/e[+-]/i);
    expect(caption).toContain("1000000000000000 个模块");
  });
  it("极大有限值格式化为可读的定点数字，不出现科学计数法", () => {
    const caption = imageCaption("赛道", { ...stats, totalLength: Number.MAX_VALUE, footprint: { w: Number.MAX_VALUE, h: 600 } });
    expect(caption).not.toMatch(/e[+-]/i);
    expect(caption).toMatch(/总长 \d+\.00 m/);
    expect(caption).toMatch(/场地 \d+\.00 × 6\.00 m/);
  });

  it("赛道名中的控制字符被清洗，空名称回退到占位文案", () => {
    const dirty = "测试\n赛道\u200b\r\t";
    const caption = imageCaption(dirty, stats);
    expect(caption).toBe("测试赛道 · 5 个模块 · 总长 12.35 m · 场地 8.00 × 6.00 m");
    expect(caption).not.toMatch(/[\r\n\t]/u);
    expect(imageCaption("   \u200b ", stats)).toContain("未命名赛道");
  });

  it("损坏的占地容器按 0 处理，不让图片导出抛错", () => {
    for (const footprint of [null, undefined, 42, "bad"]) {
      const caption = imageCaption("赛道", { ...stats, footprint } as never);
      expect(caption).toContain("场地 0.00 × 0.00 m");
      expect(caption).not.toContain("NaN");
    }
  });

  it("统计容器损坏时按零值生成图注，不让图片导出抛 TypeError", () => {
    for (const damaged of [null, undefined, 42, "bad"]) {
      let caption = "";
      expect(() => { caption = imageCaption("赛道", damaged as never); }).not.toThrow();
      expect(caption).toContain("0 个模块");
      expect(caption).toContain("总长 0.00 m");
      expect(caption).toContain("场地 0.00 × 0.00 m");
    }
  });
});
