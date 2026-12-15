import { describe, expect, it } from "vitest";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualGeometry } from "./visual-geometry";
import { buildVisualScene } from "@/jiangmen/adapter";

describe("飞鼠换道器 WebGL 3D 网格高度", () => {
  it("两段坡道在 3D 几何里确实抬升到坡顶（不是纯平贴地）", () => {
    const def = getPieceDef("musasabi-changer")!;
    const layout = buildPiecePreviewLayout(def);
    const scene = buildVisualScene(layout, "height");
    const geometry = buildVisualGeometry(scene);

    // VISUAL_UNIT_SCALE = 0.01；江门单位 1mm=0.12，100mm=12 单位 => 0.12 世界单位。
    // 赛道宽 59cm = 0.59 世界单位，坡高约为赛道宽的 1/5，肉眼应可见。
    expect(geometry.bounds.maxZ - geometry.bounds.minZ).toBeGreaterThan(0.08);
  });
});
