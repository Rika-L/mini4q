import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene } from "@/jiangmen";
import { buildVisualGeometry } from "./visual-geometry";

describe("buildVisualGeometry 缓存", () => {
  it("同一场景重复构建返回同一份不可变几何", () => {
    const def = getCatalog(5).find((item) => item.id === "bank-30") ?? getCatalog(5)[0]!;
    const scene = buildVisualScene(buildPiecePreviewLayout(def));
    const first = buildVisualGeometry(scene);
    const second = buildVisualGeometry(scene);
    expect(second).toBe(first);
    expect(second.meshes).toBe(first.meshes);
    const snapshot = first.meshes.map((mesh) => Array.from(mesh.positions.slice(0, 9)));
    expect(second.meshes.map((mesh) => Array.from(mesh.positions.slice(0, 9)))).toEqual(snapshot);
  });
});
