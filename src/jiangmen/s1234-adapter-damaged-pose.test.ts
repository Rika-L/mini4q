import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildLayout } from "@/core/geom";
import { buildTrackModules } from "./adapter";
import { solveTrackLayoutTS } from "./geometry";

type PiecePatch = Record<string, unknown>;

function layoutWithDamagedPiece(patch: PiecePatch) {
  const base = createPiece("straight-full");
  const damaged = { ...base, ...patch } as typeof base;
  return buildLayout({ ...createTrack(), pieces: [damaged] });
}

function expectFiniteModules(modules: ReturnType<typeof buildTrackModules>) {
  expect(modules).toHaveLength(1);
  const module = modules[0]!;
  for (const value of [module.x, module.y, module.rotation, module.z]) {
    if (value !== undefined) expect(Number.isFinite(value)).toBe(true);
  }
}

describe("S1234 江门适配器容忍损坏位姿字段", () => {
  it("非有限转角降级为 0，不产生 NaN 旋转", () => {
    for (const turn of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "bad"]) {
      const modules = buildTrackModules(layoutWithDamagedPiece({ turn }));
      expectFiniteModules(modules);
      expect(modules[0]!.rotation).toBe(0);
    }
  });

  it("自由位姿的非有限坐标/朝向降级为 0，不产生 NaN 坐标", () => {
    for (const free of [
      { x: Number.NaN, y: 10, heading: 0 },
      { x: 10, y: Number.POSITIVE_INFINITY, heading: 0 },
      { x: 10, y: 10, heading: Number.NEGATIVE_INFINITY },
    ]) {
      const modules = buildTrackModules(layoutWithDamagedPiece({ free }));
      expectFiniteModules(modules);
    }
  });

  it("损坏位姿传给几何求解器不会输出非有限坐标", () => {
    const layout = layoutWithDamagedPiece({
      turn: Number.NaN,
      free: { x: Number.NaN, y: Number.POSITIVE_INFINITY, heading: Number.NaN },
    });
    const solved = solveTrackLayoutTS({ laneCount: 5, modules: buildTrackModules(layout) });
    expect(solved.status).not.toBe("broken");
    for (const module of solved.modules) {
      for (const point of module.centerline) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
      }
    }
  });
});
