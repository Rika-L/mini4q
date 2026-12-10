import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { buildLayout } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildTrackLayout, TRACK_CATALOG } from "@/jiangmen/adapter";
import { prepareVisualLayout } from "@/jiangmen/visual-layout";
import { heightColor } from "./height-color";

/**
 * 高度色必须反映路面真实空间高度：横坡弯经 visualBank 抬升、下游直道被
 * alignChain 对齐后，同一段直道的 5 条车道高度相差数十毫米。2D 取色必须
 * 逐车道取各自高度，才会像 3D/Canvas 一样出现横向高度渐变。
 */
describe("2D 高度色取逐车道真实高度", () => {
  const raw = JSON.parse(fs.readFileSync("C:/Users/Administrator/ego/slope-colors-20261210/track1111.mini4qu.json", "utf8"));
  const layout = buildLayout(trackSchema.parse(raw));

  it("视觉几何中被抬高的直道：5 条车道高度各不相同", () => {
    const solved = buildTrackLayout(layout, TRACK_CATALOG);
    const visual = prepareVisualLayout(solved, TRACK_CATALOG);
    const raised = solved.modules.find((module) => {
      if (module.catalogId !== "straight-full") return false;
      const vm = visual.modules.find((item: { id: string }) => item.id === module.id) as { inlet: { z: number } } | undefined;
      return vm && (vm.inlet.z - (module.inlet.z ?? 0)) / 0.12 > 100;
    });
    expect(raised, "应存在被横坡弯道抬高的直道").toBeDefined();
    const meshes = visual.meshes.filter((item: { moduleId: string }) => item.moduleId === raised!.id) as Array<{ left: Array<{ z: number }>; right: Array<{ z: number }> }>;
    expect(meshes).toHaveLength(5);
    const heights = meshes.map((mesh: { left: Array<{ z: number }>; right: Array<{ z: number }> }) => (mesh.left[0]!.z + mesh.right[0]!.z) / 2 / 0.12);
    const colors = heights.map((height) => heightColor(height));
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(50);
    expect(new Set(colors).size, "5 条车道应有不同高度色").toBe(5);
  });

  it("普通直道各车道高度相同，仍为均匀色", () => {
    const solved = buildTrackLayout(layout, TRACK_CATALOG);
    const visual = prepareVisualLayout(solved, TRACK_CATALOG);
    const flat = solved.modules.find((module) => {
      if (module.catalogId !== "straight-full") return false;
      const vm = visual.modules.find((item: { id: string }) => item.id === module.id) as { inlet: { z: number } } | undefined;
      return vm && Math.abs(vm.inlet.z - (module.inlet.z ?? 0)) / 0.12 < 1 && (module.inlet.z ?? 0) === 0;
    });
    expect(flat).toBeDefined();
    const meshes = visual.meshes.filter((item: { moduleId: string }) => item.moduleId === flat!.id) as Array<{ left: Array<{ z: number }>; right: Array<{ z: number }> }>;
    const heights = meshes.map((mesh: { left: Array<{ z: number }>; right: Array<{ z: number }> }) => (mesh.left[0]!.z + mesh.right[0]!.z) / 2 / 0.12);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  });
});
