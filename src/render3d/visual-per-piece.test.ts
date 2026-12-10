import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import type { PieceDef } from "@/core/model/types";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { CM_TO_UNITS, MM_TO_UNITS } from "@/jiangmen/adapter";
import { buildVisualSceneFor3D } from "./visual-scene-data";
import { catalog } from "@/jiangmen/catalog";
import type { KLVisualScene } from "@/jiangmen/types";

/**
 * 逐零件审计江门 Canvas 3D 场景与零件目录的一致性。
 * 场景与求解结果按 layout 实例缓存，46 个零件只构建一次。
 */

const EPS = 1e-4;
const defs = getCatalog(5);

interface PieceCase {
  def: PieceDef;
  kdef: (typeof catalog)[string];
  scene: KLVisualScene;
  expectedDelta: number;
}

const contexts = new Map<string, PieceCase>();

function contextFor(def: PieceDef): PieceCase {
  const cached = contexts.get(def.id);
  if (cached) return cached;
  const kdef = catalog[def.kunlunId!];
  if (!kdef) throw new Error(`${def.id} 缺少江门目录映射`);
  const layout = buildPiecePreviewLayout(def);
  const scene = buildVisualSceneFor3D(layout);
  // 数据库 elevation 已按 1 mm = 0.12 单位换算；这里校验换算系数没有被改掉。
  expect(kdef.physical?.unitsPerMm ?? MM_TO_UNITS, def.id).toBeCloseTo(MM_TO_UNITS, 6);
  // CM_TO_UNITS 用于自由摆放入口坐标，公开导出以约束后续适配器改动。
  expect(CM_TO_UNITS).toBeCloseTo(MM_TO_UNITS * 10, 6);
  const result = {
    def,
    kdef,
    scene,
    expectedDelta: kdef.elevation.at(-1)!.z - kdef.elevation[0]!.z,
  };
  contexts.set(def.id, result);
  return result;
}

function roadFaces(scene: KLVisualScene, laneIndex?: number) {
  return scene.faces.filter((face) => face.type === "road" && (laneIndex === undefined || face.laneIndex === laneIndex));
}

function endpointDelta(scene: KLVisualScene, laneIndex: number): number {
  const faces = roadFaces(scene, laneIndex);
  expect(faces.length, `lane ${laneIndex} 没有路面`).toBeGreaterThan(0);
  const first = faces[0]!.points;
  const last = faces.at(-1)!.points;
  expect(first.length, `lane ${laneIndex} 首段面点数`).toBeGreaterThanOrEqual(4);
  expect(last.length, `lane ${laneIndex} 末段面点数`).toBeGreaterThanOrEqual(4);
  const startZ = ((first[0]!.z ?? 0) + (first[3]!.z ?? 0)) / 2;
  const endZ = ((last[1]!.z ?? 0) + (last[2]!.z ?? 0)) / 2;
  return endZ - startZ;
}

function* allScenePoints(scene: KLVisualScene) {
  for (const face of scene.faces) yield* face.points;
  for (const line of scene.lines) yield* line.points;
  for (const support of scene.supports) {
    yield support.from;
    yield support.to;
  }
  for (const print of scene.roadPrints) yield* print.points;
  yield* scene.ground;
}

function outerWallTopZ(scene: KLVisualScene, laneIndex: number, side: "left" | "right"): number | undefined {
  const faces = scene.faces.filter(
    (face) => face.type === "wall" && face.laneIndex === laneIndex && face.wallSide === side,
  );
  const top = faces.at(-1)?.points[2]?.z;
  return top ?? undefined;
}

const cliffPairCache = new Map<string, KLVisualScene>();
function cliffPairScene(id: string): KLVisualScene {
  const cached = cliffPairCache.get(id);
  if (cached) return cached;
  const track = {
    ...createTrack(),
    id: `cliff-audit-${id}`,
    pieces: [createPiece(id, { uid: "cliff-under-audit" }), createPiece("straight-full", { uid: "after-cliff" })],
  };
  const scene = buildVisualSceneFor3D(buildLayout(track));
  cliffPairCache.set(id, scene);
  return scene;
}

describe("江门 Canvas 3D 逐零件几何审计", () => {
  it("五轨目录包含 46 个零件", () => {
    expect(defs).toHaveLength(46);
  });

  for (const def of defs) {
    const item = contextFor(def);

    it(`${def.id}: 场景非空、坐标有限、覆盖 5 条车道且无隐藏模块`, () => {
      const { scene } = item;
      expect(scene.faces.length, `${def.id} 没有可绘制面`).toBeGreaterThan(0);
      expect(scene.moduleCount, def.id).toBe(1);

      const badPoint = [...allScenePoints(scene)].find(
        (point) =>
          !Number.isFinite(point.x) ||
          !Number.isFinite(point.y) ||
          (point.z !== undefined && !Number.isFinite(point.z)),
      );
      expect(badPoint, `${def.id} 存在非有限坐标`).toBeUndefined();

      const lanes = new Set(roadFaces(scene).map((face) => face.laneIndex));
      for (let lane = 0; lane < 5; lane++) expect(lanes.has(lane), `${def.id} 缺少车道 ${lane}`).toBe(true);
      expect(scene.hiddenAfterUnknownIds ?? [], `${def.id} 存在隐藏模块`).toEqual([]);
    });

    it(`${def.id}: 路面端点高差、方向与 elevation 首尾差一致`, () => {
      const { scene, expectedDelta } = item;
      for (let lane = 0; lane < 5; lane++) {
        const delta = endpointDelta(scene, lane);
        expect(Math.abs(delta - expectedDelta), `${def.id} lane ${lane} 高差`).toBeLessThan(EPS);
        if (expectedDelta > EPS) expect(delta, `${def.id} lane ${lane} 应为上坡`).toBeGreaterThan(0);
        if (expectedDelta < -EPS) expect(delta, `${def.id} lane ${lane} 应为下坡`).toBeLessThan(0);
      }
    });
  }

  for (const def of defs.filter((item) => /^bank-(straight|corner)-/.test(item.id))) {
    it(`${def.id}: 横坡件左右墙顶高度不同`, () => {
      const { scene } = contextFor(def);
      const left = outerWallTopZ(scene, 0, "left");
      const right = outerWallTopZ(scene, 4, "right");
      expect(left, `${def.id} 缺少左外墙`).toBeDefined();
      expect(right, `${def.id} 缺少右外墙`).toBeDefined();
      expect(Math.abs(left! - right!), `${def.id} 横坡被展平`).toBeGreaterThan(1);
    });
  }

  describe("彩虹换道器", () => {
    const item = defs.find((def) => def.id === "rainbow-changer")!;

    it("黄色拱面与贴地车道并存", () => {
      const { scene } = contextFor(item);
      const yellow = roadFaces(scene).filter((face) => face.color.toLowerCase() === "#ffbf00");
      expect(yellow.length, "缺少黄色拱面").toBeGreaterThan(0);
      const maxZ = Math.max(...roadFaces(scene).flatMap((face) => face.points.map((point) => point.z ?? 0)));
      expect(maxZ, "拱面没有高度").toBeGreaterThan(20);
      const groundLane = roadFaces(scene, 4);
      expect(groundLane.length).toBeGreaterThan(0);
      expect(Math.max(...groundLane.flatMap((face) => face.points.map((point) => Math.abs(point.z ?? 0))))).toBeLessThan(EPS);
    });

    it("拱洞未被大面积 base 填实", () => {
      const { scene } = contextFor(item);
      const maxZ = Math.max(...roadFaces(scene).flatMap((face) => face.points.map((point) => point.z ?? 0)));
      const baseFaces = scene.faces.filter((face) => face.type === "base");
      expect(baseFaces.length).toBeGreaterThan(0);
      const maxSpan = Math.max(
        ...baseFaces.map((face) =>
          Math.max(...face.points.map((point) => point.z ?? 0)) -
          Math.min(...face.points.map((point) => point.z ?? 0)),
        ),
      );
      expect(maxSpan, "base 覆盖了拱下空间").toBeLessThan(maxZ * 0.15);
    });
  });

  describe("断崖", () => {
    for (const def of defs.filter((item) => item.id.startsWith("cliff-"))) {
      it(`${def.id}: 拼接后出现 cliffCuts 或 drop-face`, () => {
        const scene = cliffPairScene(def.id);
        expect(scene.cliffCuts.length + scene.faces.filter((face) => face.type === "drop-face").length, def.id).toBeGreaterThan(0);
      });

      if ((catalog[def.kunlunId!]!.cliffDeckZ ?? 0) > 0) {
        const deckZ = catalog[def.kunlunId!]!.cliffDeckZ!;
        it(`${def.id}: ${deckZ} 单位的落差体现为 drop-face`, () => {
          const scene = cliffPairScene(def.id);
          const drops = scene.faces.filter((face) => face.type === "drop-face");
          expect(drops.length, `${def.id} 没有绘制落差面`).toBeGreaterThan(0);
          const span = Math.max(
            ...drops.map((face) =>
              Math.max(...face.points.map((point) => point.z ?? 0)) -
              Math.min(...face.points.map((point) => point.z ?? 0)),
            ),
          );
          expect(span, `${def.id} 落差面高度`).toBeGreaterThan(deckZ * 0.5);
        });
      }
    }
  });

  for (const def of defs.filter((item) => item.id === "start" || item.id === "start-120")) {
    it(`${def.id}: 起跑线路印存在`, () => {
      const { scene } = contextFor(def);
      expect(scene.faces.filter((face) => face.type === "road-paint").length, def.id).toBeGreaterThan(0);
    });
  }
});
