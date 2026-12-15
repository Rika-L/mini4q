import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import type { Track } from "../model/types";
import { getPieceDef } from "../catalog";
import { buildLayout, CLOSE_TOLERANCE, checkClosure, resolveAutoTurn, TRACK_WIDTH, type PieceLayout } from "../geom/layout";

const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

/**
 * 起点是 60 cm 半长，所以第一条边用「起点 + 全长直道 + 半长直道」凑满 240 cm；
 * 其余三条边各是「两条全长直道 + 90° 弯道」，最后再用一个弯道接回起点。
 * 每条边的直道都是 240 cm，加上两端弯道各 60 cm，中心线正方形边长 360 cm，占地 420 cm。
 */
function rectangle(): Track {
  const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
  const side = [createPiece("corner-90"), createPiece("straight-full"), createPiece("straight-full")];
  return {
    ...base,
    pieces: [
      createPiece("start"),
      createPiece("straight-full"),
      createPiece("straight-half"),
      ...side,
      ...side,
      ...side,
      createPiece("corner-90"),
    ],
  };
}

describe("模块摆放", () => {
  it("损坏的模块项按未知零件处理，不让摆放抛异常", () => {
    for (const bad of [null, undefined, 42, "bad"]) {
      const track: Track = {
        ...createTrack(),
        pieces: [createPiece("start"), bad as never],
      };
      expect(() => buildLayout(track)).not.toThrow();
      const layout = buildLayout(track);
      expect(layout.pieces).toHaveLength(2);
      expect(layout.pieces[1]!.def).toBeUndefined();
      expect(layout.pieces[1]!.samples.outline).toEqual([]);
    }
  });

  it("模块转角为 undefined/非有限值时按 0 处理，不污染布局朝向", () => {
    for (const turn of [undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const track: Track = {
        ...createTrack(),
        pieces: [createPiece("start"), createPiece("straight-full", { turn })],
      };
      const row = buildLayout(track).pieces[1]!;
      expect(row.entry.heading).toBe(0);
      expect(row.exit.heading).toBe(0);
      expect(row.samples.centerline.every((s) => Number.isFinite(s.heading))).toBe(true);
    }
  });

  it("joinedPairs keeps high piece indices distinct", () => {
    const pieces = Array.from({ length: 65537 }, (_, index) => createPiece("straight-full", { uid: `piece-${index}` }));
    const layout = buildLayout({ ...createTrack(), pieces });
    expect(layout.closure.joinedPairs).toContainEqual([65535, 65536]);
    expect(layout.closure.joinedPairs).not.toContainEqual([65536, 0]);
  });

  it("free heading is sanitized before layout", () => {
    for (const heading of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const track: Track = {
        ...createTrack(),
        pieces: [createPiece("start"), createPiece("straight-full", { free: { x: 200, y: 100, heading } })],
      };
      const row = buildLayout(track).pieces[1]!;
      expect(Number.isFinite(row.entry.heading)).toBe(true);
      expect(Number.isFinite(row.exit.heading)).toBe(true);
      expect(row.samples.centerline.every((sample) => Number.isFinite(sample.heading))).toBe(true);
    }
  });

  it("矩形赛道可以闭合", () => {
    const layout = buildLayout(rectangle());
    expect(layout.closure.closed).toBe(true);
    expect(layout.closure.offset).toBeLessThanOrEqual(CLOSE_TOLERANCE.position);
    expect(Math.abs(layout.closure.headingDiff)).toBeLessThanOrEqual(CLOSE_TOLERANCE.heading);
  });

  it("100mm 直道夹在两块模块之间时不会把自己的端口合并成一个环", () => {
    // 10 cm 是最短模块的长度；端口合并容差必须小于它，
    // 否则直道自身的入口和出口会被当成同一个节点，闭合检测会多算一个环。
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [
        createPiece("start", { free: { x: 0, y: 0, heading: 0 } }),
        createPiece("straight-100", { free: { x: 60, y: 0, heading: 0 } }),
        createPiece("straight-full", { free: { x: 70, y: 0, heading: 0 } }),
        createPiece("straight-full", { free: { x: 190, y: 0, heading: 0 } }),
      ],
    };
    const layout = buildLayout(track);
    expect(layout.pieces[1].joint.gap).toBe(0);
    expect(layout.pieces[2].joint.gap).toBe(0);
    expect(layout.pieces[3].joint.gap).toBe(0);
    expect(layout.closure.loops).toBe(0);
    expect(layout.closure.closed).toBe(false);
  });

  it("占地是包含赛道宽度的外接矩形", () => {
    const layout = buildLayout(rectangle());
    near(layout.stats.footprint.w, 419);
    near(layout.stats.footprint.h, 419);
  });

  it("总长度按昆仑圈长累加", () => {
    const layout = buildLayout(rectangle());
    const start = getPieceDef("start")!;
    const half = getPieceDef("straight-half")!;
    const full = getPieceDef("straight-full")!;
    const corner = getPieceDef("corner-90")!;
    near(layout.stats.totalLength, start.lapLength + half.lapLength + 7 * full.lapLength + 4 * corner.lapLength);
    near(layout.stats.centerlineLength, start.length + half.length + 7 * full.length + 4 * corner.length);
    expect(layout.stats.pieceCount).toBe(13);
  });

  it("统计难点模块，所有零件均来自昆仑规范", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("dragonback"), createPiece("corner-90")] };
    const stats = buildLayout(track).stats;
    expect(stats.challengeCount).toBe(1);
    expect(stats.estimatedPieces).toBe(0);
    near(stats.maxHeight, 75);
  });

  it("镜像弯道向右转", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("corner-90", { flip: true })] };
    const last = buildLayout(track).pieces[1];
    near(last.exit.x, 120);
    near(last.exit.y, -60);
    near(last.exit.heading, -90);
  });

  it("附加转角作用在模块入口", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("straight-full", { turn: 90 })] };
    const last = buildLayout(track).pieces[1];
    near(last.entry.heading, 90);
    near(last.exit.x, 60);
    near(last.exit.y, 120);
    near(last.exit.heading, 90);
  });

  it("缺少一个弯道时赛道不闭合，并给出偏差量", () => {
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [createPiece("start"), createPiece("straight-full"), createPiece("corner-90"), createPiece("straight-full")],
    };
    const { closure } = buildLayout(track);
    expect(closure.closed).toBe(false);
    near(closure.offset, 300);
    near(closure.headingDiff, 90);
  });

  it("断崖落到地面后高度归零", () => {
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [createPiece("start"), createPiece("bank-30"), createPiece("cliff-ground")],
    };
    const last = buildLayout(track).pieces[2];
    near(last.entry.z, 160.77);
    near(last.exit.z, 0);
  });

  it("高度按连接传播：坡道后的直道保持高处，断崖后回到地面", () => {
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [
        createPiece("start"),
        createPiece("bank-30"),
        createPiece("straight-full"),
        createPiece("cliff-ground"),
        createPiece("straight-full"),
      ],
    };
    const pieces = buildLayout(track).pieces;
    near(pieces[1].entry.z, 0);
    near(pieces[1].exit.z, 160.77);
    near(pieces[2].entry.z, 160.77);
    near(pieces[2].exit.z, 160.77);
    near(pieces[3].entry.z, 160.77);
    near(pieces[3].exit.z, 0);
    near(pieces[4].entry.z, 0);
    near(pieces[4].exit.z, 0);
  });

  it("拆下坡道：断链的模块从地面算起", () => {
    const base = createTrack();
    const pieces = [
      createPiece("start"),
      createPiece("bank-30"),
      createPiece("straight-full", { free: { x: 600, y: 300, heading: 0 } }),
    ];
    const layout = buildLayout({ ...base, pieces });
    near(layout.pieces[1].exit.z, 160.77);
    near(layout.pieces[2].entry.z, 0);
    near(layout.pieces[2].exit.z, 0);
  });

  it("目录中不存在的模块按零长度处理", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("no-such-piece"), createPiece("straight-half")] };
    const layout = buildLayout(track);
    expect(layout.pieces[1].def).toBeUndefined();
    expect(layout.pieces[1].samples.outline).toHaveLength(0);
    near(layout.pieces[2].entry.x, 60);
  });

  it("立交换道器按昆仑端口直连，不产生横向错位", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("overpass-changer"), createPiece("straight-full")] };
    const last = buildLayout(track).pieces[2];
    near(last.entry.y, 0);
    near(last.entry.heading, 0);
  });

  it("不同轨数的赛道宽度不同", () => {
    expect(TRACK_WIDTH[5]).toBe(59);
    expect(TRACK_WIDTH[3]).toBe(36);
  });
});

describe("弯道自动转向", () => {
  const corner = () => createPiece("corner-90", { autoTurn: true });

  it("连续添加自动转向的弯道会一路向左绕回起点", () => {
    const base = createTrack();
    const side = [corner(), createPiece("straight-full"), createPiece("straight-full")];
    const firstSide = [createPiece("straight-full"), createPiece("straight-half")];
    const layout = buildLayout({ ...base, pieces: [createPiece("start"), ...firstSide, ...side, ...side, ...side, corner()] });
    expect(layout.closure.closed).toBe(true);
    expect(layout.pieces.filter((p) => p.def?.path.kind === "arc").every((p) => p.flip === false)).toBe(true);
  });

  it("手动指定方向后不再自动决定", () => {
    const base = createTrack();
    const track = { ...base, pieces: [createPiece("start"), createPiece("straight-full"), createPiece("corner-90", { flip: true })] };
    expect(buildLayout(track).pieces[2].flip).toBe(true);
  });

  it("自动转向会避开已经摆好的赛道", () => {
    // 只有起点（沿 x 轴 0～60 cm）时，在 (30, 60) 处朝北进入弯道：
    // 向右的出口离起点更近，但弯道会压在起点直道上，所以应当向左
    const previous = buildLayout({ ...createTrack(), pieces: [createPiece("start")] }).pieces;
    const cornerDef = buildLayout({ ...createTrack(), pieces: [createPiece("corner-90")] }).pieces[0].def!;
    const entry = { x: 30, y: 60, heading: 90, z: 0, roll: 0 };
    expect(resolveAutoTurn(previous, cornerDef, entry, TRACK_WIDTH[5])).toBe(false);
  });

  it("两个方向都不冲突时，选出口离起点更近的一侧", () => {
    const previous = buildLayout({ ...createTrack(), pieces: [createPiece("start")] }).pieces;
    const cornerDef = buildLayout({ ...createTrack(), pieces: [createPiece("corner-90")] }).pieces[0].def!;
    // 在 (300, 300) 处朝南：向左的出口在 (360, 240)，向右的出口在 (240, 240)，右侧更靠近起点
    const entry = { x: 300, y: 300, heading: -90, z: 0, roll: 0 };
    expect(resolveAutoTurn(previous, cornerDef, entry, TRACK_WIDTH[5])).toBe(true);
  });
});

describe("闭合判定", () => {
  const def = getPieceDef("straight-full")!;
  const pose = (x: number, y: number, heading = 0, z = 0) => ({ x, y, heading, z, roll: 0 });
  const piece = (index: number, entry: ReturnType<typeof pose>, exit: ReturnType<typeof pose>): PieceLayout =>
    ({
      index,
      piece: createPiece("straight-full"),
      def,
      entry,
      exit,
      joint: { gap: 0, headingDiff: 0 },
      flip: false,
      samples: { entry, exit, centerline: [], left: [], right: [], outline: [{ x: 0, y: 0 }] },
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    }) as unknown as PieceLayout;

  it("有且仅有一个环就算闭合，朝向和高度不参与判断", () => {
    const closure = checkClosure([
      piece(0, pose(0, 0), pose(100, 0)),
      piece(1, pose(100, 0), pose(0, 0, 170, 75)),
    ]);
    expect(closure.loops).toBe(1);
    expect(closure.closed).toBe(true);
    expect(closure.heightDiff).toBe(75);
  });

  it("没有成环时给出末端偏差", () => {
    const closure = checkClosure([piece(0, pose(0, 0), pose(100, 0)), piece(1, pose(100, 0), pose(200, 0))]);
    expect(closure.loops).toBe(0);
    expect(closure.closed).toBe(false);
    near(closure.offset, 200);
  });

  it("有两个环时不算闭合", () => {
    const closure = checkClosure([
      piece(0, pose(0, 0), pose(100, 0)),
      piece(1, pose(100, 0), pose(0, 0)),
      piece(2, pose(100, 0), pose(200, 0)),
      piece(3, pose(200, 0), pose(100, 0)),
    ]);
    expect(closure.loops).toBe(2);
    expect(closure.closed).toBe(false);
  });

  it("单个模块自身端口重合不算闭合", () => {
    const closure = checkClosure([piece(0, pose(0, 0), pose(0, 0))]);
    expect(closure.loops).toBe(0);
    expect(closure.closed).toBe(false);
  });
});
