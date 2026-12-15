import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { getPieceDef } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackLayout, buildTrackModules } from "./adapter";
import { solveTrackLayoutTS } from "./geometry";

describe("赛道几何求解", () => {
  it("45 个零件都能求解出单模块布局", () => {
    for (const def of getCatalog(5)) {
      const modules = buildTrackModules(buildPiecePreviewLayout(def));
      expect(modules, def.id).toHaveLength(1);
      const solved = solveTrackLayoutTS({ laneCount: 5, modules });
      expect(solved.status, def.id).not.toBe("broken");
      expect(solved.modules, def.id).toHaveLength(1);
      expect(solved.meshes.length, def.id).toBeGreaterThan(0);
    }
  });

  it("顺序拼接赛道能连成一条完整路径", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start"),
        createPiece("straight-full"),
        createPiece("corner-90", { turn: 0 }),
        createPiece("rainbow-changer"),
      ],
    };
    const solved = buildTrackLayout(buildLayout(track));
    expect(solved.modules).toHaveLength(4);
    expect(solved.connections.filter((connection) => connection.connected).length).toBeGreaterThanOrEqual(3);
    expect(solved.meshes.length).toBeGreaterThan(0);
  });

  it("同一零件定义重复求解得到一致几何", () => {
    const modules = buildTrackModules(buildPiecePreviewLayout(getPieceDef("bank-30")!));
    const first = solveTrackLayoutTS({ laneCount: 5, modules });
    const second = solveTrackLayoutTS({ laneCount: 5, modules });
    expect(second.centerline).toEqual(first.centerline);
    expect(second.boundaries).toEqual(first.boundaries);
  });
});
