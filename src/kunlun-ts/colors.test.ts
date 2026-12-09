import { describe, expect, it } from "vitest";
import original from "@/kunlun/track-database-colors";
import { footprints } from "@/core/catalog/footprints";
import { catalog, catalogIds } from "./catalog";
import { surfaceColor, type SurfaceShape } from "./colors";

describe("昆仑数据层 TS 移植", () => {
  it("目录与足迹数据覆盖同样 45 个零件", () => {
    expect(catalogIds).toHaveLength(45);
    const mappedKunlunIds = new Set(Object.values(footprints).map((footprint) => footprint.kunlunId));
    for (const id of catalogIds) {
      expect(catalog[id]!.databaseShape, id).toBeDefined();
      expect(mappedKunlunIds.has(id), id).toBe(true);
    }
  });

  it("取色函数与原版逐点一致", () => {
    const originalSurface = (original as unknown as { surfaceColor: (shape: SurfaceShape, z: number, t: number) => string }).surfaceColor;
    const zSamples = [0, 10, 37.5, 75, 112.5, 150, 225, 300, 450, 600, 900];
    const tSamples = [0, 0.2, 0.5, 0.8, 1];
    for (const id of catalogIds) {
      const shape = catalog[id]!.databaseShape as SurfaceShape;
      for (const z of zSamples) {
        for (const t of tSamples) {
          expect(surfaceColor(shape, z, t), `${id} z=${z} t=${t}`).toBe(originalSurface(shape, z, t));
        }
      }
    }
  });
});
