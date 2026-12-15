import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { collectHighlightUids, collectSceneLabels, DEFAULT_YAW, resolveSceneYaw, safeVisualBounds, visualLabelText } from "./visual-scene";

describe("视觉场景取景角", () => {
  it("保留有限的 previewYaw", () => {
    expect(resolveSceneYaw(0)).toBe(0);
    expect(resolveSceneYaw(-Math.PI / 4)).toBe(-Math.PI / 4);
    expect(resolveSceneYaw(Math.PI)).toBe(Math.PI);
  });

  it("非有限或缺失的 previewYaw 回退到默认角度", () => {
    expect(resolveSceneYaw(undefined)).toBe(DEFAULT_YAW);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(resolveSceneYaw(bad)).toBe(DEFAULT_YAW);
    }
  });
});

describe("视觉场景选中模块汇总", () => {
  it("空字符串 uid 与 null 选中状态不同，仍进入高亮列表", () => {
    expect(collectHighlightUids(null)).toEqual([]);
    expect(collectHighlightUids(undefined)).toEqual([]);
    expect(collectHighlightUids("")).toEqual([""]);
    expect(collectHighlightUids(null, [""])).toEqual([""]);
  });

  it("合并单个与多选 uid 时去重并忽略非法值", () => {
    expect(collectHighlightUids("a", ["b", "a", "", 42 as never])).toEqual(["a", "b", ""]);
  });
});

describe("视觉场景标注汇总", () => {
  it("标注数组缺失时返回空列表而不是抛错", () => {
    const scene = { faces: [] } as unknown as KLVisualScene;
    expect(collectSceneLabels(scene, true)).toEqual([]);
    expect(collectSceneLabels(scene, false)).toEqual([]);
  });

  it("保留正常标注并合并难度标注", () => {
    const label = { text: "普通", point: { x: 0, y: 0, z: 0 } };
    const difficulty = { text: "难点", point: { x: 1, y: 1, z: 0 } };
    const scene = { labels: [label], difficultyLabels: [difficulty] } as KLVisualScene;
    expect(collectSceneLabels(scene, true)).toEqual([label, difficulty]);
    expect(collectSceneLabels(scene, false)).toEqual([]);
  });

  it("visual label text is normalized for corrupt imports", () => {
    expect(visualLabelText({ text: "  实测  " })).toBe("实测");
    expect(visualLabelText({ text: 42 } as never)).toBe("42");
    expect(visualLabelText({ text: null } as never)).toBe("标注");
    expect(visualLabelText({})).toBe("标注");
  });

  it("跳过锚点缺失或坐标非有限的标注，正常标注仍然保留", () => {
    const valid = { text: "正常", point: { x: 2, y: 3, z: 4 } };
    const validWithoutZ = { text: "无高度", point: { x: 5, y: 6 } };
    const missingPoint = { text: "无锚点" };
    const nanX = { text: "NaN-X", point: { x: Number.NaN, y: 0, z: 0 } };
    const infY = { text: "Infinity-Y", point: { x: 0, y: Number.POSITIVE_INFINITY, z: 0 } };
    const nanZ = { text: "NaN-Z", point: { x: 0, y: 0, z: Number.NaN } };
    const scene = {
      labels: [missingPoint, nanX, valid],
      difficultyLabels: [infY, nanZ, validWithoutZ],
    } as unknown as KLVisualScene;
    expect(collectSceneLabels(scene, true)).toEqual([valid, validWithoutZ]);
  });
});

describe("视觉场景取景边界", () => {
  it("有限边界保持不变", () => {
    const bounds = { minX: -1, maxX: 2, minY: 0, maxY: 3, minZ: -4, maxZ: 5 };
    expect(safeVisualBounds(bounds)).toBe(bounds);
  });

  it("非有限或倒置边界回退到单位盒，避免相机得到无限跨度", () => {
    const invalid = [
      { minX: Number.NaN, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 },
      { minX: -Number.MAX_VALUE, maxX: Number.MAX_VALUE, minY: 0, maxY: 1, minZ: 0, maxZ: 1 },
      { minX: 2, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 },
    ];
    for (const bounds of invalid) {
      const safe = safeVisualBounds(bounds);
      expect(Object.values(safe).every(Number.isFinite)).toBe(true);
      expect(safe.maxX - safe.minX).toBe(1);
    }
  });
});

describe("视觉场景汇总容忍畸形容器", () => {
  it("缺失或非对象的取景边界回退到单位盒而不抛错", () => {
    const unit = safeVisualBounds({ minX: -0.5, maxX: 0.5, minY: -0.5, maxY: 0.5, minZ: -0.5, maxZ: 0.5 });
    for (const bad of [null, undefined, 42, "bounds"]) {
      expect(() => safeVisualBounds(bad as never)).not.toThrow();
      expect(safeVisualBounds(bad as never)).toEqual(unit);
    }
  });

  it("场景对象缺失时标注汇总返回空列表而不抛错", () => {
    for (const bad of [null, undefined, 42]) {
      expect(() => collectSceneLabels(bad as never, true)).not.toThrow();
      expect(collectSceneLabels(bad as never, true)).toEqual([]);
    }
  });

  it("多选容器损坏时按空列表处理而不抛错", () => {
    for (const bad of [null, 42, {}, "ab"]) {
      expect(() => collectHighlightUids("a", bad as never)).not.toThrow();
      expect(collectHighlightUids("a", bad as never)).toEqual(["a"]);
    }
  });
});
