import { describe, expect, it } from "vitest";
import { intersects, layoutLabels } from "./labels";

const measure = (text: string) => text.length * 12;
const center = (box: { rect: { x: number; y: number; w: number; h: number } }) => ({
  x: box.rect.x + box.rect.w / 2,
  y: box.rect.y + box.rect.h / 2,
});

describe("难点说明标签布局", () => {
  it("跳过非有限目标或方向的标签", () => {
    const boxes = layoutLabels([
      { text: "合法", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } },
      { text: "坏坐标", target: { x: Number.NaN, y: 100 }, outward: { x: 0, y: -1 } },
      { text: "坏方向", target: { x: 100, y: 100 }, outward: { x: Number.POSITIVE_INFINITY, y: 0 } },
    ], measure, []);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].text).toBe("合法");
  });

  it("非法 bounds 被忽略，标签仍以有限坐标可见", () => {
    const item = [{ text: "坡头", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } }];
    const boxes = layoutLabels(item, measure, [], { bounds: { x: Number.NaN, y: 0, w: 400, h: 400 } });
    expect(boxes).toHaveLength(1);
    expect(Number.isFinite(boxes[0].rect.x)).toBe(true);
    expect(Number.isFinite(boxes[0].rect.y)).toBe(true);
    expect(Number.isFinite(boxes[0].anchor.x)).toBe(true);
  });
  it("标签放在赛道外侧，引线起点在标签边上", () => {
    const [box] = layoutLabels([{ text: "坡头", target: { x: 300, y: 100 }, outward: { x: 0, y: -1 } }], measure, []);
    const c = center(box);
    expect(c.y).toBeLessThan(100);
    expect(box.anchor.y).toBeGreaterThan(box.rect.y);
    expect(box.anchor.y).toBeLessThanOrEqual(box.rect.y + box.rect.h + 1e-6);
    expect(box.target).toEqual({ x: 300, y: 100 });
  });

  it("零长度方向时标签仍偏离目标，不覆盖锚点", () => {
    const target = { x: 200, y: 150 };
    const [box] = layoutLabels([{ text: "居中难点", target, outward: { x: 0, y: 0 } }], measure, []);
    const c = center(box);
    expect(Math.hypot(c.x - target.x, c.y - target.y)).toBeGreaterThan(20);
    expect(Number.isFinite(box.anchor.x)).toBe(true);
    expect(Number.isFinite(box.anchor.y)).toBe(true);
  });

  it("标签之间互不重叠", () => {
    const items = Array.from({ length: 8 }, (_, i) => ({
      text: `难点 ${i + 1}`,
      target: { x: 200 + i * 12, y: 300 },
      outward: { x: 0, y: 1 },
    }));
    const boxes = layoutLabels(items, measure, []);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        expect(intersects(boxes[i].rect, boxes[j].rect)).toBe(false);
      }
    }
  });

  it("标签避开障碍物", () => {
    const obstacle = { x: 250, y: 60, w: 200, h: 80 };
    const [box] = layoutLabels([{ text: "波浪道", target: { x: 350, y: 150 }, outward: { x: 0, y: -1 } }], measure, [obstacle]);
    expect(intersects(box.rect, obstacle)).toBe(false);
  });

  it("非有限障碍物不会干扰有效障碍物的避让", () => {
    const obstacle = { x: 250, y: 60, w: 200, h: 80 };
    const bad = { x: Number.NaN, y: 0, w: 0, h: 0 };
    const [box] = layoutLabels(
      [{ text: "波浪道", target: { x: 350, y: 150 }, outward: { x: 0, y: -1 } }],
      measure,
      [bad, obstacle],
    );
    expect(intersects(box.rect, obstacle)).toBe(false);
  });

  it("损坏的标签项与障碍物不会让标注布局抛错", () => {
    const valid = { text: "坡道", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } };
    const badItems = [null, undefined, 42, { ...valid, target: null }, { ...valid, outward: null }];
    let boxes: ReturnType<typeof layoutLabels> = [];
    expect(() => { boxes = layoutLabels(badItems as never, measure, []); }).not.toThrow();
    expect(boxes).toHaveLength(0);

    expect(() => layoutLabels(
      [valid],
      measure,
      [null, undefined, 42, { x: 0, y: 0, w: 10, h: 10 }] as never,
    )).not.toThrow();
  });

  it("标签项或障碍物容器损坏时按空集合处理，不让标注布局抛 TypeError", () => {
    const valid = { text: "坡道", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } };
    for (const bad of [null, undefined, 42, { length: 1 }]) {
      let boxes: ReturnType<typeof layoutLabels> | undefined;
      expect(() => { boxes = layoutLabels(bad as never, measure, []); }).not.toThrow();
      expect(boxes).toEqual([]);
      expect(() => { boxes = layoutLabels([valid], measure, bad as never); }).not.toThrow();
      expect(boxes).toHaveLength(1);
    }
  });

  it("文本字段损坏的标签项被跳过，不会把非字符串交给标注布局", () => {
    const valid = { text: "坡道", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } };
    const bad = [null, undefined, 42, {}, { toString: 1 }].map((text) => ({ ...valid, text }));
    const boxes = layoutLabels([...bad, valid] as never, measure, []);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].text).toBe("坡道");
    expect(typeof boxes[0].text).toBe("string");
  });

  it("标签不超出可用区域", () => {
    const bounds = { x: 0, y: 0, w: 300, h: 200 };
    const boxes = layoutLabels(
      [
        { text: "立体波浪", target: { x: 20, y: 100 }, outward: { x: -1, y: 0 } },
        { text: "1/2顺上旋", target: { x: 280, y: 100 }, outward: { x: 1, y: 0 } },
      ],
      measure,
      [],
      { bounds },
    );
    for (const box of boxes) {
      expect(box.rect.x).toBeGreaterThanOrEqual(0);
      expect(box.rect.x + box.rect.w).toBeLessThanOrEqual(300);
    }
  });

  it("所有方向都被挡住时仍然给出标签", () => {
    const everywhere = { x: -5000, y: -5000, w: 10000, h: 10000 };
    const boxes = layoutLabels([{ text: "断崖", target: { x: 10, y: 10 }, outward: { x: 1, y: 0 } }], measure, [everywhere]);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].text).toBe("断崖");
  });

  it("兜底标签也留在可用区域内", () => {
    const bounds = { x: 0, y: 0, w: 300, h: 200 };
    const everywhere = { x: -5000, y: -5000, w: 10000, h: 10000 };
    const [box] = layoutLabels(
      [{ text: "断崖", target: { x: 10, y: 10 }, outward: { x: 1, y: 0 } }],
      measure,
      [everywhere],
      { bounds },
    );
    expect(box.rect.x).toBeGreaterThanOrEqual(bounds.x);
    expect(box.rect.x + box.rect.w).toBeLessThanOrEqual(bounds.x + bounds.w);
    expect(box.anchor.x).toBeGreaterThanOrEqual(box.rect.x - 1e-6);
    expect(box.anchor.x).toBeLessThanOrEqual(box.rect.x + box.rect.w + 1e-6);
  });

  it("兜底标签比可用区域还宽时收缩到区域内", () => {
    const bounds = { x: 0, y: 0, w: 100, h: 100 };
    const everywhere = { x: -5000, y: -5000, w: 10000, h: 10000 };
    const [box] = layoutLabels(
      [{ text: "这是一个很长的难点标签名称", target: { x: 50, y: 50 }, outward: { x: 0, y: -1 } }],
      measure,
      [everywhere],
      { bounds },
    );
    expect(box.rect.x).toBeGreaterThanOrEqual(bounds.x);
    expect(box.rect.x + box.rect.w).toBeLessThanOrEqual(bounds.x + bounds.w);
    expect(box.rect.y).toBeGreaterThanOrEqual(bounds.y);
    expect(box.rect.y + box.rect.h).toBeLessThanOrEqual(bounds.y + bounds.h);
  });

  it("同名标签只测量一次", () => {
    const measured: string[] = [];
    const countingMeasure = (text: string) => {
      measured.push(text);
      return text.length * 12;
    };
    const items = Array.from({ length: 4 }, (_, index) => ({
      text: "重复标签",
      target: { x: 100 + index * 30, y: 100 },
      outward: { x: 0, y: 1 },
    }));
    layoutLabels(items, countingMeasure, []);
    expect(measured).toEqual(["重复标签"]);
  });

  it("测量结果非法时退化为最小标签宽度", () => {
    for (const badMeasure of [() => Number.NaN, () => Number.POSITIVE_INFINITY, () => -100]) {
      const [box] = layoutLabels(
        [{ text: "异常", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } }],
        badMeasure,
        [],
      );
      expect(box.rect.w).toBe(16);
      expect(Number.isFinite(box.rect.x)).toBe(true);
      expect(Number.isFinite(box.rect.y)).toBe(true);
    }
  });

  it("non-finite size options fall back to defaults without NaN geometry", () => {
    const items = [{ text: "坡道", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } }];
    const normal = layoutLabels(items, measure, [])[0];
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const key of ["height", "gap", "padding"] as const) {
        const [box] = layoutLabels(items, measure, [], { [key]: bad });
        expect(box.rect).toEqual(normal.rect);
        expect(box.anchor).toEqual(normal.anchor);
        expect(Number.isFinite(box.rect.x)).toBe(true);
        expect(Number.isFinite(box.rect.y)).toBe(true);
        expect(Number.isFinite(box.anchor.x)).toBe(true);
        expect(Number.isFinite(box.anchor.y)).toBe(true);
      }
    }
  });

  it("负尺寸选项回退到默认值，避免负高度与负间距", () => {
    const items = [{ text: "坡道", target: { x: 100, y: 100 }, outward: { x: 0, y: -1 } }];
    const normal = layoutLabels(items, measure, [])[0];
    for (const key of ["height", "gap", "padding"] as const) {
      const [box] = layoutLabels(items, measure, [], { [key]: -10 });
      expect(box.rect).toEqual(normal.rect);
      expect(box.anchor).toEqual(normal.anchor);
      expect(box.rect.h).toBeGreaterThan(0);
    }
  });

  it("intersects honors padding and stays symmetric", () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    const gap = { x: 13, y: 0, w: 10, h: 10 };
    expect(intersects(a, gap)).toBe(false);
    expect(intersects(a, gap, 3)).toBe(true);
    expect(intersects(gap, a, 3)).toBe(true);
    expect(intersects(a, gap, 2)).toBe(false);
  });
});
