import { describe, expect, it } from "vitest";
import { fitCaptionFont, imageLayout } from "./export";

/** 模拟 Canvas measureText：按字符数 × 字号估算，足以验证字号收缩逻辑 */
function fakeCtx(): CanvasRenderingContext2D {
  const ctx = {
    font: "",
    measureText(text: string) {
      const size = Number(ctx.font.match(/(\d+)px/)?.[1] ?? 16);
      return { width: text.length * size * 0.55 };
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

describe("导出图片底部说明字号", () => {
  const font = "sans-serif";

  it("短文本保持最大字号", () => {
    const ctx = fakeCtx();
    expect(fitCaptionFont(ctx, "短说明", 1400, font).size).toBe(28);
  });

  it("长文本自动缩小字号以放进可用宽度", () => {
    const ctx = fakeCtx();
    const long = "很长很长的赛道名称".repeat(30);
    const result = fitCaptionFont(ctx, long, 1400, font);
    expect(result.size).toBeLessThan(28);
    // 字号缩到下限后仍超宽时，由调用方的截断逻辑兜底；这里只验证字号确实收缩
    expect(result.size).toBeGreaterThanOrEqual(14);
  });

  it("字号有下限，不会无限缩小", () => {
    const ctx = fakeCtx();
    const result = fitCaptionFont(ctx, "x".repeat(500), 140, font);
    expect(result.size).toBe(14);
  });
});

describe("导出画布的内容区与说明区分段", () => {
  const bounds = { minX: 0, maxX: 1000, minY: 0, maxY: 500 };

  it("有说明文字时，赛道内容区高度比总高度少一个说明区", () => {
    const withCaption = imageLayout(bounds, 1600, 60, true);
    const without = imageLayout(bounds, 1600, 60, false);
    expect(withCaption.captionHeight).toBeGreaterThan(0);
    expect(withCaption.contentHeight).toBe(withCaption.height - withCaption.captionHeight);
    // 内容区恰好是不带说明时的画布高度，赛道不会被压缩或溢出
    expect(withCaption.contentHeight).toBe(without.height);
  });

  it("无说明文字时说明区高度为 0", () => {
    const image = imageLayout(bounds, 1600, 60, false);
    expect(image.captionHeight).toBe(0);
    expect(image.contentHeight).toBe(image.height);
  });
});

describe("导出画布尺寸上限", () => {
  it("极端高宽比赛道不会生成超大画布", () => {
    const tall = imageLayout({ minX: 0, maxX: 10, minY: 0, maxY: 1000 }, 1600, 60, true);
    expect(tall.height).toBeLessThanOrEqual(4000);
    expect(tall.width).toBeLessThanOrEqual(1600);
    // 宽高比应保持（内容区 10:1000）
    expect(tall.width).toBeLessThan(300);
  });

  it("普通比例赛道保持请求宽度", () => {
    const square = imageLayout({ minX: 0, maxX: 1000, minY: 0, maxY: 1000 }, 1600, 60, true);
    expect(square.width).toBe(1600);
    expect(square.height).toBeLessThanOrEqual(4000);
  });
});
