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
    expect(surfaceColor({ key: "start" }, 0, 0).toLowerCase()).toBe("#e97075");
    expect(surfaceColor({ kind: "cliff" }, 0, 0).toLowerCase()).toBe("#e65459");
    expect(surfaceColor({ color: "#123456", heightColor: false }, 0, 0).toLowerCase()).toBe("#123456");
  });
});
