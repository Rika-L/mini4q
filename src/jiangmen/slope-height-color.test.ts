import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout, buildVisualScene, TRACK_CATALOG } from "./adapter";
import { prepareVisualLayout } from "./visual-layout";
import { heightColor } from "@/render2d/height-color";

/**
 * 横坡弯道经昆仑 visualBank 整体抬升后，下游模块会被 alignChain 抬高。
 * 求解层的高度传播不感知这一步：发夹弯中间的直道标称 106mm，视觉几何却在
 * 412mm。高度色必须取视觉几何的真实高度，否则 2D 是浅黄、3D 是橙色，
 * 同一段赛道颜色不连续，斜面也不会沿高度渐变。
 */
describe("高度色按视觉几何真实高度", () => {
  const track = {
    ...createTrack(),
    pieces: [
      createPiece("start"),
      createPiece("straight-full"),
      createPiece("bank-20"),
      createPiece("bank-corner-20"),
      createPiece("straight-full"),
      createPiece("bank-corner-20"),
      createPiece("bank-20"),
      createPiece("straight-full"),
    ],
  };

  it("3D 路面颜色取 quad 顶点的真实高度，而非求解层标称海拔", () => {
    const layout = buildLayout(track);
    const solved = buildTrackLayout(layout);
    const visualScene = buildVisualScene(layout, "height");
    const visual = prepareVisualLayout(solved, TRACK_CATALOG);

    // 找到被 alignChain 抬高的直道：视觉高度明显高于求解层高度
    const raised = solved.modules.find((module) => {
      if (module.catalogId !== "straight-full") return false;
      const vm = visual.modules.find((item: { id: string }) => item.id === module.id) as { inlet: { z: number } } | undefined;
      return vm && (vm.inlet.z - (module.inlet.z ?? 0)) / 0.12 > 100;
    });
    expect(raised, "应存在被横坡弯道抬高的直道").toBeDefined();

    const faces = visualScene.faces.filter((face) => face.type === "road" && face.moduleId === raised!.id);
    expect(faces.length).toBeGreaterThan(0);
    const mesh = visual.meshes.find((item: { moduleId: string }) => item.moduleId === raised!.id)!;
    const realHeight = (mesh.left[0]!.z + mesh.right[0]!.z) / 2 / 0.12;
    // 颜色应等于真实几何高度对应的色，而不是求解层标称高度对应的色
    expect(faces[0]!.color).toBe(heightColor(realHeight));
    expect(faces[0]!.color).not.toBe(heightColor((raised!.inlet.z ?? 0) / 0.12));
  });

  it("横坡弯道颜色覆盖其真实几何高度的完整范围（斜面沿高度渐变）", () => {
    const layout = buildLayout(track);
    const solved = buildTrackLayout(layout);
    const visualScene = buildVisualScene(layout, "height");
    const visual = prepareVisualLayout(solved, TRACK_CATALOG);

    for (const bank of solved.modules.filter((module) => module.catalogId === "bank-corner-20")) {
      const faces = visualScene.faces.filter((face) => face.type === "road" && face.moduleId === bank.id);
      const mesh = visual.meshes.find((item: { moduleId: string }) => item.moduleId === bank.id)!;
      const heights = mesh.left.map((point: { z: number }, index: number) => (point.z + mesh.right[index]!.z) / 2 / 0.12);
      const low = Math.min(...heights);
      const high = Math.max(...heights);
      // 横坡弯是斜面：颜色必须随真实高度从低端渐变到高端，而不是整段一个色
      const colors = new Set(faces.map((face) => face.color));
      expect(colors.size, "横坡弯路面应呈渐变色").toBeGreaterThan(10);
      expect([...colors]).toContain(heightColor(low));
      expect([...colors]).toContain(heightColor(high));
    }
  });
});
