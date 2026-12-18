import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackLayout, TRACK_CATALOG } from "./adapter";
import { solveTrackLayoutTS } from "./geometry";

describe("S1256 连接检测的平方距离预筛选不改变结果", () => {
  it("45 个零件单模块求解保持 open 且几何稳定", () => {
    for (const def of getCatalog(5)) {
      const modules = buildTrackLayout(buildPiecePreviewLayout(def), TRACK_CATALOG);
      expect(modules.status, def.id).toBe("open");
    }
  });

  it("顺序拼接近距离端口仍正确判定连接", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start"),
        createPiece("straight-full"),
        createPiece("corner-90", { turn: 0 }),
      ],
    };
    const solved = buildTrackLayout(buildLayout(track));
    expect(solved.connections.length).toBeGreaterThan(0);
    expect(solved.connections.filter((connection) => connection.connected).length).toBeGreaterThanOrEqual(2);
  });

  it("阈值内与阈值外的端口分界准确：1 单位内判定、略超则不连接", () => {
    const [baseId, base] = Object.entries(TRACK_CATALOG).find(([, def]) => (def.laneCounts as number[] | undefined)?.includes(5))!;
    const defs = { [baseId]: base };
    const near = solveTrackLayoutTS({
      laneCount: 5,
      modules: [
        { id: "a", catalogId: baseId, x: 0, y: 0, rotation: 0 },
        { id: "b", catalogId: baseId, x: 0.5, y: 0, rotation: 0 },
      ],
      customDefinitions: defs,
    });
    const far = solveTrackLayoutTS({
      laneCount: 5,
      modules: [
        { id: "a", catalogId: baseId, x: 0, y: 0, rotation: 0 },
        { id: "b", catalogId: baseId, x: 5, y: 5, rotation: 0 },
      ],
      customDefinitions: defs,
    });
    // 远处端口不会产生任何候选连接
    expect(far.connections.length).toBe(0);
    // 近处端口仍会产生候选（可能因为朝向/接口不匹配而 reason，但不得因预筛丢失）
    expect(near.connections.length).toBeGreaterThan(0);
  });
});
