import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeTrack } from "@/core/geom";
import type { Track } from "@/core/model/types";
import { fitCaptionFont, imageLayout, renderTrackImage } from "./export";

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

  it("非有限可用宽度降到最小字号而不抛错", () => {
    const ctx = fakeCtx();
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, -10]) {
      expect(() => fitCaptionFont(ctx, "说明", width, font)).not.toThrow();
      expect(fitCaptionFont(ctx, "说明", width, font).size).toBeGreaterThanOrEqual(14);
    }
  });

  it("测量宽度为非有限值时保持默认字号，不因 NaN 比较误缩到最小字号", () => {
    const ctx = {
      font: "",
      measureText: () => ({ width: Number.NaN }),
    } as unknown as CanvasRenderingContext2D;
    expect(fitCaptionFont(ctx, "说明", 800, font).size).toBe(28);
  });
});

describe("导出画布的内容区与说明区分段", () => {
  const bounds = { minX: 0, maxX: 1000, minY: 0, maxY: 500 };

  it("有说明文字时，赛道内容区高度比总高度少一个说明区", () => {
    const withCaption = imageLayout(bounds, 1600, 60, true);
    const without = imageLayout(bounds, 1600, 60, false);
    expect(withCaption.captionHeight).toBeGreaterThan(0);
    // 内容区高度固定，不因是否带说明而改变；总高度只多出说明区
    expect(withCaption.contentHeight).toBe(without.contentHeight);
    expect(withCaption.height - without.height).toBe(withCaption.captionHeight);
  });

  it("无说明文字时说明区高度为 0", () => {
    const image = imageLayout(bounds, 1600, 60, false);
    expect(image.captionHeight).toBe(0);
    expect(image.contentHeight).toBe(image.height - 120);
  });

  it("非有限取景边界仍生成完整画布尺寸", () => {
    const bad = { minX: Number.NaN, maxX: Number.NaN, minY: Number.POSITIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY };
    const image = imageLayout(bad, 1600, 60, true);
    expect(Number.isFinite(image.width)).toBe(true);
    expect(Number.isFinite(image.height)).toBe(true);
    expect(Number.isFinite(image.contentHeight)).toBe(true);
    expect(image.height).toBeGreaterThan(0);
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

  it("非法尺寸与过大留白不会生成零或负画布", () => {
    const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 50 };
    expect(imageLayout(bounds, Number.NaN, 60, true).width).toBeGreaterThan(0);
    expect(imageLayout(bounds, -100, 60, true).width).toBeGreaterThan(0);
    const hugePadding = imageLayout(bounds, 1600, 5000, true);
    expect(hugePadding.width).toBeGreaterThan(0);
    expect(hugePadding.height).toBeGreaterThan(0);
  });

  it("超大宽度被钳制到内存安全范围", () => {
    const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 50 };
    expect(imageLayout(bounds, 1e9, 60, true).width).toBeLessThanOrEqual(4000);
  });

  it("内容与说明区至少保留一个像素高度", () => {
    const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 50 };
    const image = imageLayout(bounds, 4000, 1999, true);
    expect(image.contentHeight).toBeGreaterThanOrEqual(1);
    expect(image.height).toBeGreaterThanOrEqual(image.captionHeight + 1);
  });

  it("极宽极扁的赛道仍保留至少一个内容像素高度", () => {
    const flat = imageLayout({ minX: 0, maxX: 1e9, minY: 0, maxY: 1 }, 1600, 60, true);
    expect(flat.contentHeight).toBeGreaterThanOrEqual(1);
    expect(flat.height).toBeGreaterThanOrEqual(flat.captionHeight + 2);
  });

  it("大留白下总高度仍遵守画布上限", () => {
    const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 50 };
    const image = imageLayout(bounds, 4000, 1999.5, true);
    expect(image.height).toBeLessThanOrEqual(4000);
  });

  it("请求 1px 宽度时仍保留水印与图注所需的画布宽度", () => {
    const bounds = { minX: 0, maxX: 100, minY: 0, maxY: 50 };
    const image = imageLayout(bounds, 1, 0, true);
    expect(image.width).toBeGreaterThanOrEqual(200);
  });
});

describe("导出图片底部说明文字的位置", () => {
  afterEach(() => vi.unstubAllGlobals());

  const track: Track = {
    version: 1,
    id: "caption-position",
    name: "说明位置测试",
    rails: 5,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    pieces: [],
  };

  function stubCanvas(): { canvas: HTMLCanvasElement; fillText: ReturnType<typeof vi.fn>; setTransform: ReturnType<typeof vi.fn> } {
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const fillText = vi.fn();
    const setTransform = vi.fn();
    const noop = () => {};
    const ctx = new Proxy(
      { font: "", textAlign: "", textBaseline: "", fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1, canvas },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<string, unknown>)[prop as string];
          if (prop === "measureText") return (text: string) => ({ width: text.length * 14 });
          if (prop === "fillText") return fillText;
          if (prop === "setTransform") return setTransform;
          if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop: noop });
          if (prop === "getImageData" || prop === "createImageData") {
            return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          }
          return noop;
        },
        set(target, prop, value) {
          (target as Record<string, unknown>)[prop as string] = value;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement["getContext"];
    vi.stubGlobal("document", { createElement: () => canvas });
    return { canvas, fillText, setTransform };
  }

  it("非法尺寸不会让导出相机产生 NaN 变换", () => {
    const { setTransform } = stubCanvas();
    expect(renderTrackImage(track, { caption: "说明", padding: Number.NaN })).not.toBeNull();
    expect(renderTrackImage(track, { caption: "说明", width: Number.NaN, padding: 60 })).not.toBeNull();
    for (const call of setTransform.mock.calls) {
      for (const value of call) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("caption 画在预留说明带正中，而不是内容区留白里", () => {
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const fillText = vi.fn();
    const noop = () => {};
    const ctx = new Proxy(
      { font: "", textAlign: "", textBaseline: "", fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1, canvas },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<string, unknown>)[prop as string];
          if (prop === "measureText") return (text: string) => ({ width: text.length * 14 });
          if (prop === "fillText") return fillText;
          if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop: noop });
          if (prop === "getImageData" || prop === "createImageData") {
            return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          }
          return noop;
        },
        set(target, prop, value) {
          (target as Record<string, unknown>)[prop as string] = value;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement["getContext"];
    vi.stubGlobal("document", { createElement: () => canvas });

    const caption = "赛道说明";
    const image = renderTrackImage(track, { caption });
    expect(image).toBe(canvas);

    const layout = imageLayout(analyzeTrack(track).layout.stats.bounds, 1600, 60, true);
    const y = layout.contentHeight + 60 + layout.captionHeight / 2;
    expect(layout.contentHeight).toBeLessThan(y);
    // 说明文字与水印在底部 padding 之上，距图片底边至少 60px，不再贴边被裁
    expect(layout.height - y).toBeGreaterThanOrEqual(60);
    expect(fillText).toHaveBeenCalledWith(caption, 60, y);
  });
});
