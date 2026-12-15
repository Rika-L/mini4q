import { describe, expect, it } from "vitest";
import { getPieceDef } from "@/core/catalog";
import { MUSASABI_T } from "@/core/catalog/musasabi-spec";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene } from "./adapter";

describe("飞鼠换道器 3D 网格高度", () => {
  it("起跳段爬升到坡顶、落地段从坡顶回落，断口两侧都在高位", () => {
    const def = getPieceDef("musasabi-changer")!;
    const layout = buildPiecePreviewLayout(def);
    const scene = buildVisualScene(layout, "height");
    const roadFaces = scene.faces.filter((face) => face.type === "road");
    const usages = new Set(roadFaces.map((face) => face.laneIndex));

    // 5 条平地车道 + 起跳段 + 落地段。
    expect(usages.has(5)).toBe(true);
    expect(usages.has(6)).toBe(true);

    const zOf = (laneIndex: number) =>
      roadFaces
        .filter((face) => face.laneIndex === laneIndex)
        .flatMap((face) => face.points.map((point) => point.z ?? 0));

    const launchZ = zOf(5);
    const landingZ = zOf(6);
    const flatZ = zOf(0);

    // 江门单位：1mm = 0.12，坡顶 100mm = 12 单位。
    expect(Math.max(...launchZ) - Math.min(...launchZ)).toBeGreaterThan(8);
    expect(Math.max(...landingZ) - Math.min(...landingZ)).toBeGreaterThan(8);
    // 平地车道保持 0 高度。
    expect(Math.max(...flatZ) - Math.min(...flatZ)).toBeLessThan(0.01);
    // 起跳末端（断口前）与落地起点（断口后）都处于高位：两条坡顶正对。
    expect(Math.max(...launchZ)).toBeGreaterThan(10);
    expect(Math.max(...landingZ)).toBeGreaterThan(10);

    // 断口区间内两条坡道（lane 5/6）都不跨越缺口：物理 sampleGround 不会在
    // 高位采样到隐形桥面，赛车只能腾空飞越。下方 5 条平地车道仍在，属正常地面。
    const span = def.length * 1.2;
    const gapStartX = MUSASABI_T.launchEnd * span;
    const gapEndX = MUSASABI_T.landStart * span;
    const bridging = roadFaces.filter((face) => {
      if (face.laneIndex !== 5 && face.laneIndex !== 6) return false;
      const xs = face.points.map((point) => point.x);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      return minX < gapEndX && maxX > gapStartX;
    });
    expect(bridging).toHaveLength(0);
  });

  it("断口两端有落地的实体垂直切面，坡道不是悬空纸片", () => {
    const def = getPieceDef("musasabi-changer")!;
    const layout = buildPiecePreviewLayout(def);
    const scene = buildVisualScene(layout, "height");

    const caps = scene.faces.filter((face) => face.type === "end-cap");
    const launchCap = caps.find((face) => face.laneIndex === 5 && face.portName === "outlet");
    const landingCap = caps.find((face) => face.laneIndex === 6 && face.portName === "inlet");
    expect(launchCap).toBeDefined();
    expect(landingCap).toBeDefined();

    for (const cap of [launchCap!, landingCap!]) {
      const topZ = Math.max(...cap.points.map((point) => point.z ?? 0));
      const bottomZ = Math.min(...cap.points.map((point) => point.z ?? 0));
      // 端面从坡顶一直切到地面，而不是只有 6mm 薄壳。
      expect(topZ - bottomZ).toBeGreaterThan(8);
      expect(bottomZ).toBeLessThan(1);
    }

    const sideFaces = scene.faces.filter(
      (face) => face.type === "base" && (face.laneIndex === 5 || face.laneIndex === 6),
    );
    expect(sideFaces.length).toBeGreaterThan(0);
    for (const face of sideFaces) {
      const bottomZ = Math.min(...face.points.map((point) => point.z ?? 0));
      expect(bottomZ).toBeLessThan(1);
    }
  });
});
