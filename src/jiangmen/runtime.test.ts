import { describe, expect, it } from "vitest";
import { angleFamilyFromCatalogId, isAngleBankCatalogId, isAngleCurveCatalogId, isAngleSlopeCatalogId } from "./runtime";

describe("轨道分类判断", () => {
  it("正常目录标识返回正确家族与分类", () => {
    expect(angleFamilyFromCatalogId("slope-30")).toBe(30);
    expect(angleFamilyFromCatalogId("bank-curve-45")).toBe(45);
    expect(angleFamilyFromCatalogId("ramp-half")).toBe(20);
    expect(angleFamilyFromCatalogId("straight-full")).toBeNull();
    // 家族识别把 slope-20 当作 20 度坡道，坡度分类判定必须保持一致。
    expect(angleFamilyFromCatalogId("slope-20")).toBe(20);
    expect(isAngleSlopeCatalogId("slope-20")).toBe(true);
    expect(isAngleSlopeCatalogId("slope-45")).toBe(true);
    expect(isAngleBankCatalogId("bank-curve-30")).toBe(true);
    expect(isAngleCurveCatalogId("bank-curve-30")).toBe(true);
  });

  it("非字符串标识安全降级为普通零件而不抛错", () => {
    for (const bad of [null, undefined, 42, {}, ["slope-30"]]) {
      expect(() => angleFamilyFromCatalogId(bad as never)).not.toThrow();
      expect(angleFamilyFromCatalogId(bad as never)).toBeNull();
      expect(() => isAngleSlopeCatalogId(bad as never)).not.toThrow();
      expect(isAngleSlopeCatalogId(bad as never)).toBe(false);
      expect(isAngleBankCatalogId(bad as never)).toBe(false);
      expect(isAngleCurveCatalogId(bad as never)).toBe(false);
    }
  });
});
