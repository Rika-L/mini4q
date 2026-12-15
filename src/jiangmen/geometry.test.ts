import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { getPieceDef } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { catalog } from "./catalog";
import { buildTrackLayout, buildTrackModules } from "./adapter";
import { solveTrackLayoutTS } from "./geometry";
import type { KLCatalogDef } from "./types";

describe("赛道几何求解", () => {
  it("非法车道数返回 broken 布局而不是抛 RangeError", () => {
    for (const laneCount of [Number.NaN, -1, 2.5, Number.POSITIVE_INFINITY]) {
      expect(() => solveTrackLayoutTS({ laneCount, modules: [] })).not.toThrow();
      const solved = solveTrackLayoutTS({ laneCount, modules: [] });
      expect(solved.status).toBe("broken");
      expect(solved.issues).toContainEqual({ code: "invalid-draft", moduleIds: [] });
    }
  });

  it("缺失路径或高度采样的自定义定义按不支持模块处理", () => {
    const [baseId, base] = Object.entries(catalog).find(([, def]) => (def.laneCounts as number[] | undefined)?.includes(5))!;
    for (const patch of [{ localPath: null }, { elevation: null }, { localPath: [base.localPath[0]] }]) {
      const def = { ...base, ...patch } as never;
      const customDefinitions = { [baseId]: def };
      expect(() => solveTrackLayoutTS({
        laneCount: 5,
        modules: [{ id: "m1", catalogId: baseId, x: 0, y: 0, rotation: 0 }],
        customDefinitions,
      })).not.toThrow();
      const solved = solveTrackLayoutTS({
        laneCount: 5,
        modules: [{ id: "m1", catalogId: baseId, x: 0, y: 0, rotation: 0 }],
        customDefinitions,
      });
      expect(solved.status).toBe("broken");
      expect(solved.issues).toContainEqual({ code: "unsupported-module", moduleIds: ["m1"] });
    }
  });

  it("路径或高度数组内的损坏顶点按不支持模块处理", () => {
    const [baseId, base] = Object.entries(catalog).find(([, def]) => (def.laneCounts as number[] | undefined)?.includes(5))!;
    const patches = [
      { localPath: [base.localPath[0], null, ...base.localPath.slice(2)] },
      { localPath: [base.localPath[0], { x: Number.NaN, y: 0 }, ...base.localPath.slice(2)] },
      { elevation: [base.elevation[0], null, ...base.elevation.slice(2)] },
      { elevation: [base.elevation[0], { t: 1, z: Number.POSITIVE_INFINITY }, ...base.elevation.slice(2)] },
    ];
    for (const patch of patches) {
      const def = { ...base, ...patch } as never;
      const customDefinitions = { [baseId]: def };
      const input = {
        laneCount: 5,
        modules: [{ id: "m1", catalogId: baseId, x: 0, y: 0, rotation: 0 }],
        customDefinitions,
      };
      expect(() => solveTrackLayoutTS(input)).not.toThrow();
      expect(solveTrackLayoutTS(input).status).toBe("broken");
    }
  });

  it("端口定义损坏的自定义定义按不支持模块处理", () => {
    const [baseId, base] = Object.entries(catalog).find(([, def]) => (def.laneCounts as number[] | undefined)?.includes(5))!;
    const patches = [
      { inlet: null },
      { outlet: null },
      { inlet: { ...base.inlet, x: Number.NaN } },
      { outlet: { ...base.outlet, heading: Number.POSITIVE_INFINITY } },
      { inlet: { ...base.inlet, heading: undefined } },
    ];
    for (const patch of patches) {
      const def = { ...base, ...patch } as never;
      const customDefinitions = { [baseId]: def };
      const input = {
        laneCount: 5,
        modules: [{ id: "m1", catalogId: baseId, x: 0, y: 0, rotation: 0 }],
        customDefinitions,
      };
      expect(() => solveTrackLayoutTS(input)).not.toThrow();
      expect(solveTrackLayoutTS(input).status).toBe("broken");
      expect(solveTrackLayoutTS(input).issues).toContainEqual({ code: "unsupported-module", moduleIds: ["m1"] });
    }
  });

  it("损坏的 laneMap 按恒等映射处理，不中断连接判断", () => {
    const [baseId, base] = Object.entries(catalog).find(([, def]) => (def.laneCounts as number[] | undefined)?.includes(5))!;
    for (const laneMap of [null, 42, "all", { length: 5 }, [9]]) {
      const def = { ...base, inlet: { ...base.inlet, laneMap }, outlet: { ...base.outlet, laneMap } } as never;
      const customDefinitions = { [baseId]: def };
      expect(() => solveTrackLayoutTS({
        laneCount: 5,
        modules: [
          { id: "m1", catalogId: baseId, x: 0, y: 0, rotation: 0 },
          { id: "m2", catalogId: baseId, x: 100, y: 0, rotation: 0 },
        ],
        customDefinitions,
      })).not.toThrow();
    }
  });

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

  it("非有限旋转角回退为 0，不污染坐标与包围盒", () => {
    const valid = buildTrackModules(buildPiecePreviewLayout(getPieceDef("straight-full")!))[0]!;
    for (const rotation of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const solved = solveTrackLayoutTS({
        laneCount: 5,
        modules: [{ ...valid, rotation }],
      });
      const module = solved.modules[0]!;
      expect(module.pose.angle).toBe(0);
      for (const point of module.centerline) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
      }
      expect(module.aabb).toEqual(expect.objectContaining({
        minX: expect.any(Number), maxX: expect.any(Number),
        minY: expect.any(Number), maxY: expect.any(Number),
      }));
      for (const value of Object.values(module.aabb!)) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("非有限模块高度回退为 0，不污染采样点高度", () => {
    const valid = buildTrackModules(buildPiecePreviewLayout(getPieceDef("straight-full")!))[0]!;
    for (const z of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "bad"]) {
      const solved = solveTrackLayoutTS({
        laneCount: 5,
        modules: [{ ...valid, z } as never],
      });
      const module = solved.modules[0]!;
      for (const point of module.centerline) expect(Number.isFinite(point.z)).toBe(true);
      for (const point of module.inlet ? [module.inlet, module.outlet] : []) expect(Number.isFinite(point.z)).toBe(true);
      for (const mesh of solved.meshes) {
        for (const point of mesh.left) expect(Number.isFinite(point.z)).toBe(true);
        for (const point of mesh.right) expect(Number.isFinite(point.z)).toBe(true);
      }
    }
  });
});
