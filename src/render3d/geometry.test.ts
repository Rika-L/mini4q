import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createTrack } from "@/core/model/factory";
import { createPiece } from "@/core/model/factory";
import { buildTrackMesh, HEIGHT_SCALE, RAIL_HEIGHT, ROAD_THICKNESS } from "./geometry";

function layoutOf(...defIds: string[]) {
  const base = createTrack();
  return buildLayout({ ...base, pieces: defIds.map((defId) => createPiece(defId)) });
}

describe("3D 几何构建", () => {
  it("直道生成路面、护墙、车道线、护边和起跑线", () => {
    const mesh = buildTrackMesh(layoutOf("start", "straight-full"), "height");
    expect(mesh.road.indices.length).toBeGreaterThan(0);
    expect(mesh.walls.indices.length).toBeGreaterThan(0);
    expect(mesh.laneLines.indices.length).toBeGreaterThan(0);
    expect(mesh.edges.indices.length).toBeGreaterThan(0);
    expect(mesh.startLine.indices.length).toBeGreaterThan(0);
    expect(mesh.selected).toBeNull();
  });

  it("护墙高出路面 50 mm，坡道才有实体侧壁", () => {
    const mesh = buildTrackMesh(layoutOf("start"), "height");
    const ys = Array.from(mesh.walls.positions).filter((_, index) => index % 3 === 1);
    // 起点在地面（y=0），护墙顶部约 RAIL_HEIGHT，底部约 0
    expect(Math.max(...ys)).toBeCloseTo(RAIL_HEIGHT, 3);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.001);
  });

  it("坡道生成横向防滑纹，平路不生成", () => {
    const flat = buildTrackMesh(layoutOf("start", "straight-full"), "height");
    expect(flat.stripes.indices.length).toBe(0);
    const sloped = buildTrackMesh(layoutOf("start", "slope-full-up"), "height");
    expect(sloped.stripes.indices.length).toBeGreaterThan(0);
  });

  it("坐标从厘米/毫米换算成米，并让 y 轴向上", () => {
    const mesh = buildTrackMesh(layoutOf("start"), "height");
    const values = Array.from(mesh.road.positions);
    const xs = values.filter((_, index) => index % 3 === 0);
    const ys = values.filter((_, index) => index % 3 === 1);
    const zs = values.filter((_, index) => index % 3 === 2);
    // 起点入口在 (0, 0)，沿 +x 延伸：x 跨度约 1.2 米，横向宽度 0.6 米，地面高度 y≈0
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
    expect(Math.max(...ys)).toBeLessThan(0.05);
    expect(Math.min(...ys)).toBeGreaterThan(-0.05);
    // 世界 y 映射到 three 的 -z，所以从 0 向负方向延伸
    expect(Math.min(...zs)).toBeLessThan(-0.1);
  });

  it("侧壁一直落到地面，让抬高的模块露出实体支座", () => {
    const mesh = buildTrackMesh(layoutOf("start"), "height");
    const ys = Array.from(mesh.road.positions).filter((_, index) => index % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(-ROAD_THICKNESS, 4);
  });

  it("高度按 HEIGHT_SCALE 放大，上坡顶点明显高于地面", () => {
    const mesh = buildTrackMesh(layoutOf("start", "slope-full-up"), "height");
    const ys = Array.from(mesh.road.positions).filter((_, index) => index % 3 === 1);
    expect(Math.max(...ys)).toBeGreaterThan(0.2);
    expect(Math.max(...ys)).toBeCloseTo((75 / 1000) * HEIGHT_SCALE, 2);
  });

  it("选中的模块单独高亮，其余模块仍在路面网格里", () => {
    const base = createTrack();
    const track = { ...base, pieces: [createPiece("start"), createPiece("straight-full")] };
    const uid = track.pieces[1]!.uid;
    const mesh = buildTrackMesh(buildLayout(track), "height", uid);
    expect(mesh.selected).not.toBeNull();
    expect(mesh.selected!.indices.length).toBeGreaterThan(0);
    expect(mesh.road.indices.length).toBeGreaterThan(0);
    expect(mesh.laneLines.indices.length).toBeGreaterThan(0);
  });

  it("高度色让上坡两端的顶点颜色不同", () => {
    const mesh = buildTrackMesh(layoutOf("start", "slope-full-up"), "height");
    const colors = Array.from(mesh.road.colors);
    // 至少出现两种颜色，说明坡道的顶点色随高度变化
    const first = colors.slice(0, 3).join(",");
    expect(colors.some((_, i) => i % 3 === 0 && colors.slice(i, i + 3).join(",") !== first)).toBe(true);
  });
});
