import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { MUSASABI } from "../catalog/musasabi-spec";
import { trackSchema } from "../model/schema";
import { samplePiece } from "./sample";
import { getPieceDef } from "../catalog";

const track = trackSchema.parse({
  version: 1,
  id: "musasabi-probe",
  name: "musasabi probe",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [{ uid: "musa", defId: "musasabi-changer", turn: 0, flip: false }],
});

describe("飞鼠换道器核心逐车道面（图鉴 / 固定视角 3D 共用）", () => {
  const piece = analyzeTrack(track).layout.pieces[0]!;
  const surfaces = piece.samples.surfaces!;

  it("生成 5 条平地车道 + 起跳 / 落地两条坡道，共 7 条", () => {
    expect(surfaces).toHaveLength(7);
    expect(surfaces.map((surface) => surface.lane)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("五条普通车道始终贴地，不会被单条高度剖面整体抬起", () => {
    for (const surface of surfaces.slice(0, 5)) {
      const zs = surface.centerline.map((point) => point.z);
      expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(1e-9);
      expect(zs[0]).toBeCloseTo(0, 9);
    }
  });

  it("两条坡道从地面升到 / 落到权威坡顶 100mm，且中间留断口", () => {
    const launch = surfaces[5]!;
    const landing = surfaces[6]!;
    expect(Math.max(...launch.centerline.map((point) => point.z))).toBeCloseTo(MUSASABI.peakMm, 6);
    expect(Math.min(...landing.centerline.map((point) => point.z))).toBeCloseTo(0, 6);
    expect(Math.max(...landing.centerline.map((point) => point.z))).toBeCloseTo(MUSASABI.peakMm, 6);
    // 断口：起跳末端 x < 落地起点 x，gaps 对应镜像断口 t=464/1014..550/1014。
    const launchEndX = Math.max(...launch.centerline.map((point) => point.x));
    const landingStartX = Math.min(...landing.centerline.map((point) => point.x));
    expect(landingStartX - launchEndX).toBeGreaterThan(20);
  });

  it("翻转后坡道相对中心线镜像，仍与五轨平地对位", () => {
    const def = getPieceDef("musasabi-changer")!;
    const entry = { x: 0, y: 0, heading: 0, z: 0, roll: 0 };
    const normal = samplePiece(def, entry, false, 59).surfaces!;
    const flipped = samplePiece(def, entry, true, 59).surfaces!;
    const rampY = (surfaces: typeof normal, lane: number) =>
      surfaces[lane]!.centerline.map((point) => point.y);
    const normalY = rampY(normal, 5);
    const flippedY = rampY(flipped, 5);
    expect(flippedY.length).toBe(normalY.length);
    for (let i = 0; i < normalY.length; i++) {
      expect(flippedY[i]).toBeCloseTo(-normalY[i]!, 6);
    }
    // 翻转后五条普通车道仍贴地。
    for (const surface of flipped.slice(0, 5)) {
      expect(Math.max(...surface.centerline.map((point) => point.z))).toBeLessThan(1e-9);
    }
  });
});
