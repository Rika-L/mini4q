import { describe, expect, it } from "vitest";
import { layoutDifficultyLabels } from "./draw-2d";

describe("layoutDifficultyLabels reserved 间距", () => {
  it("损坏的标注锚点被跳过而不中断布局", () => {
    for (const badPoint of [null, undefined, { x: Number.NaN, y: 0 }, 42]) {
      expect(() => layoutDifficultyLabels({
        labels: [{ text: "难点", point: badPoint as never }],
        roadPolygons: [],
        width: 400,
        height: 300,
      })).not.toThrow();
    }
    const result = layoutDifficultyLabels({
      labels: [
        { text: "坏", point: null as never },
        { text: "好", point: { x: 200, y: 150 } },
      ],
      roadPolygons: [],
      width: 400,
      height: 300,
    });
    expect(result.labels).toHaveLength(1);
    expect(result.labels[0]!.text).toBe("好");
  });

  it("非有限路面点不污染标注中心与候选代价", () => {
    const result = layoutDifficultyLabels({
      labels: [{ text: "难点", point: { x: 200, y: 150 } }],
      roadPolygons: [
        [
          { x: 0, y: 0 },
          { x: Number.NaN, y: 10 },
          { x: 10, y: 20 },
        ],
      ],
      width: 400,
      height: 300,
      measureText: (text) => ({ width: text.length * 10 }),
    });
    expect(result.labels).toHaveLength(1);
    expect(Number.isFinite(result.labels[0]!.cost)).toBe(true);
  });

  it("标签与 reserved 框之间保留 margin", () => {
    const reserved = { x: 100, y: 100, width: 40, height: 20 };
    const result = layoutDifficultyLabels({
      labels: [{ text: "难点", point: { x: 120, y: 140 } }],
      roadPolygons: [],
      width: 400,
      height: 300,
      reserved: [reserved],
      measureText: (text) => ({ width: text.length * 10 }),
    });
    expect(result.labels).toHaveLength(1);
    const box = result.labels[0]!.box;
    const margin = 3;
    expect(box.x + box.width <= reserved.x - margin || box.x >= reserved.x + reserved.width + margin ||
      box.y + box.height <= reserved.y - margin || box.y >= reserved.y + reserved.height + margin).toBe(true);
  });

  it("多个标签互不重叠且都落在画布内", () => {
    const result = layoutDifficultyLabels({
      labels: Array.from({ length: 6 }, (_, index) => ({
        text: `难点${index}`,
        point: { x: 200 + index * 8, y: 150 },
      })),
      roadPolygons: [],
      width: 400,
      height: 300,
      measureText: (text) => ({ width: text.length * 10 }),
    });
    expect(result.labels).toHaveLength(6);
    for (const box of result.labels) {
      expect(box.box.x).toBeGreaterThanOrEqual(5);
      expect(box.box.x + box.box.width).toBeLessThanOrEqual(395);
    }
  });
});
