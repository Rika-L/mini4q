import { describe, expect, it } from "vitest";
import { footprints } from "@/core/catalog/footprints";
import { catalog, catalogIds } from "./catalog";
import { mix, surfaceColor, type SurfaceShape } from "./colors";

describe("赛道数据层与取色", () => {
  it("目录与足迹数据覆盖同样 45 个零件", () => {
    expect(catalogIds).toHaveLength(46);
    const mappedIds = new Set(Object.values(footprints).map((footprint) => footprint.kunlunId));
    for (const id of catalogIds) {
      expect(catalog[id]!.databaseShape, id).toBeDefined();
      expect(mappedIds.has(id), id).toBe(true);
    }
  });

  it("取色函数对色板和语义色返回合法颜色", () => {
    const zSamples = [0, 10, 37.5, 75, 112.5, 150, 225, 300, 450, 600, 900];
    const tSamples = [0, 0.2, 0.5, 0.8, 1];
    for (const id of catalogIds) {
      const shape = catalog[id]!.databaseShape as SurfaceShape;
      for (const z of zSamples) {
        for (const t of tSamples) {
          expect(surfaceColor(shape, z, t), `${id} z=${z} t=${t}`).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }
    }
  });

  it("家族色与起跑线语义色保持稳定", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(surfaceColor({ key: "start" }, 0, 0).toLowerCase()).toBe("#f7f6f2");
    expect(surfaceColor({ kind: "cliff" }, 0, 0).toLowerCase()).toBe("#e65459");
    expect(surfaceColor({ color: "#123456", heightColor: false }, 0, 0).toLowerCase()).toBe("#123456");
  });

  it("起跑线取色对非有限横向比例不抛异常并回退到起点色", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(surfaceColor({ key: "start" }, 0, bad).toLowerCase()).toBe("#f7f6f2");
    }
    for (const badZ of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(surfaceColor({ key: "start" }, badZ, 0.5)).toBe(surfaceColor({ key: "start" }, 0, 0.5));
    }
  });

  it("颜色插值把越界比例钳制到端点并共享缓存", () => {
    expect(mix("#000000", "#ffffff", -1)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 2)).toBe("#ffffff");
    expect(mix("#000000", "#ffffff", Number.NaN)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 0.5)).toBe(mix("#000000", "#ffffff", 0.5000001));
  });

  it("插值缓存键不会把不同颜色对串在一起", () => {
    const first = mix("#aabbcc", "#ddeeff", 0.25);
    const second = mix("#aabb", "#ccddeeff", 0.25);
    expect(first).toMatch(/^#[0-9a-f]{6}$/);
    expect(second).toMatch(/^#[0-9a-f]{6}$/);
    expect(second).not.toBe(first);
    expect(mix("#aabbcc", "#ddeeff", 0.25)).toBe(first);
    expect(mix("#aabb", "#ccddeeff", 0.25)).toBe(second);
  });

  it("混色复用共享颜色解析器，异常颜色按黑色处理", () => {
    expect(mix("#000000", "#123456", 1)).toBe("#123456");
    expect(mix("#000000", "#abcdef", 1)).toBe("#abcdef");
    expect(mix("#000000", "#gg0000", 1)).toBe("#000000");
    expect(mix("#000000", "#12345", 1)).toBe("#000000");
  });

  it("混色对非字符串颜色安全回退而不抛错", () => {
    expect(() => mix(null as never, "#ffffff", 0.5)).not.toThrow();
    expect(mix(null as never, "#ffffff", 1)).toBe("#ffffff");
    expect(mix("#000000", undefined as never, 1)).toBe("#ffffff");
    expect(mix(42 as never, 7 as never, 0.5)).toBe("#808080");
  });

  it("损坏的路面形状对象回退到默认颜色而不抛错", () => {
    for (const shape of [null, undefined, 42, "road"] as never[]) {
      expect(() => surfaceColor(shape, 100, 0.5)).not.toThrow();
      expect(surfaceColor(shape, 100, 0.5)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("损坏的高度着色回调按普通取色处理而不抛错", () => {
    const shape: SurfaceShape = { key: "start" };
    for (const project of [null, undefined, 42, "project", {}] as never[]) {
      expect(() => surfaceColor(shape, 100, 0.5, project)).not.toThrow();
      expect(surfaceColor(shape, 100, 0.5, project)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("同一形状不同横向位置保留独立取色", () => {
    const shape: SurfaceShape = { key: "start" };
    const colors = [0, 0.25, 0.5, 0.75, 1].map((t) => surfaceColor(shape, 0, t));
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors.map((color) => surfaceColor(shape, 0, 0.75))).toEqual(colors.map(() => colors[3]));
  });

  it("未知或原型链色板名回退到普通高度取色而不抛错", () => {
    for (const palette of ["__proto__", "constructor", "toString", "unknown"]) {
      const shape: SurfaceShape = { heightPalette: palette, peak: 100 };
      for (const z of [0, 50, 100]) {
        expect(surfaceColor(shape, z, 0.5)).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });
});
