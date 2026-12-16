import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import type { Piece, PieceDef, Track } from "../model/types";
import { AUTO_ALIGN_DISTANCE, autoAlignTrack, findMisalignments, usablePieceLayout } from "./auto-align";
import { normalizeAngle } from "./math";
import { buildLayout, TRACK_WIDTH } from "./layout";
import { samplePiece } from "./sample";

type Spec = { id: string } & Partial<Omit<Piece, "uid" | "defId">>;

describe("usablePieceLayout", () => {
  it("accepts only pieces with a definition and a non-empty outline array", () => {
    const outline = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    const base = { def: { id: "straight-full" }, samples: { outline } };
    expect(usablePieceLayout(base as never)).toBe(true);
    expect(usablePieceLayout({ ...base, def: undefined } as never)).toBe(false);
    expect(usablePieceLayout({ ...base, samples: { outline: [] } } as never)).toBe(false);
    expect(usablePieceLayout({ ...base, samples: { outline: null } } as never)).toBe(false);
    expect(usablePieceLayout({ ...base, samples: undefined } as never)).toBe(false);
  });
});

function track(...specs: Spec[]): Track {
  const base = createTrack();
  return { ...base, pieces: specs.map(({ id, ...rest }) => createPiece(id, rest)) };
}

describe("赛道自动对齐", () => {
  it("返回的修复数量与最终赛道实际变化的模块数一致", () => {
    const specs = [
      { x: 50.23417712200162, y: 15.8411550688749, heading: 18.495211619183056 },
      { x: 122.23282100271099, y: -13.810124394395446, heading: -7.742294067396919 },
      { x: 208.58380797253167, y: 18.49164010886645, heading: -14.591665265425885 },
      { x: 250.32996835202442, y: -2.598204604628591, heading: 0.2212190722214169 },
      { x: 312.43552925178574, y: 4.7888231392897795, heading: 7.0771646625721685 },
    ];
    const input = track(
      { id: "start" },
      ...specs.map((free) => ({ id: "straight-full", free })),
    );

    const result = autoAlignTrack(input);
    const changed = input.pieces.filter((piece, index) => {
      const next = result.track.pieces[index]!;
      return piece.free?.x !== next.free?.x
        || piece.free?.y !== next.free?.y
        || piece.free?.heading !== next.free?.heading
        || piece.flip !== next.flip
        || piece.autoTurn !== next.autoTurn
        || piece.turn !== next.turn;
    });

    expect(result.count).toBe(changed.length);
  });

  it("入口靠近前一个模块的出口时，平移并旋转到精确对齐", () => {
    const input = track({ id: "start" }, { id: "straight-full", free: { x: 64, y: 3, heading: 10 } });
    const result = autoAlignTrack(input);
    expect(result.count).toBe(1);
    const aligned = buildLayout(result.track).pieces[1]!;
    expect(aligned.entry.x).toBeCloseTo(60, 6);
    expect(aligned.entry.y).toBeCloseTo(0, 6);
    expect(aligned.entry.heading).toBeCloseTo(0, 6);
  });

  it("出口靠近起点入口时对接收尾，弯道前的直道也不会反向移动起点", () => {
    const input = track({ id: "start" }, { id: "straight-full", free: { x: -124, y: 2, heading: 0 } });
    const result = autoAlignTrack(input);
    expect(result.count).toBe(1);
    const aligned = buildLayout(result.track).pieces[1]!;
    expect(aligned.exit.x).toBeCloseTo(0, 6);
    expect(aligned.exit.y).toBeCloseTo(0, 6);
    expect(buildLayout(result.track).pieces[0]!.entry).toMatchObject({ x: 0, y: 0 });
  });

  it("弯道出口贴到起点入口时按旋转后的向量摆放，弯道不会被拉偏", () => {
    const curve = buildLayout(track({ id: "start" }, { id: "corner-90" })).pieces[1]!;
    const baseExit = samplePiece(curve.def!, curve.entry, curve.flip, TRACK_WIDTH[5]).exit;
    // 让弯道出口几乎水平，再把它放到起点入口附近，模拟截图里弯道接起跑线的场景
    const heading = normalizeAngle(-baseExit.heading + 8);
    const rotated = samplePiece(curve.def!, { ...curve.entry, heading }, curve.flip, TRACK_WIDTH[5]).exit;
    const free = {
      x: 0 - (rotated.x - curve.entry.x) + 3,
      y: 0 - (rotated.y - curve.entry.y) + 2,
      heading,
    };
    const input = track({ id: "start" }, { id: "corner-90", free });
    const result = autoAlignTrack(input);
    expect(result.count).toBe(1);
    const aligned = buildLayout(result.track).pieces[1]!;
    expect(aligned.exit.x).toBeCloseTo(0, 4);
    expect(aligned.exit.y).toBeCloseTo(0, 4);
    expect(aligned.exit.heading).toBeCloseTo(0, 4);
  });

  it("保留附加转角：对齐后的入口朝向仍然等于 free 朝向加 turn", () => {
    const input = track({ id: "start" }, { id: "straight-full", turn: 15, free: { x: 64, y: 3, heading: 10 } });
    const result = autoAlignTrack(input);
    const aligned = buildLayout(result.track).pieces[1]!;
    expect(aligned.entry.heading).toBeCloseTo(0, 6);
    expect(result.track.pieces[1]!.free!.heading).toBeCloseTo(-15, 6);
    expect(result.track.pieces[1]!.turn).toBe(15);
  });

  it("几毫米的视觉小缝也会被贴紧", () => {
    const input = track({ id: "start" }, { id: "straight-full", free: { x: 60.5, y: 0, heading: 0 } });
    expect(findMisalignments(buildLayout(input))).toHaveLength(1);
    const result = autoAlignTrack(input);
    expect(result.count).toBe(1);
    expect(buildLayout(result.track).pieces[1]!.entry.x).toBeCloseTo(60, 6);
  });

  it("起点不在数组首位时，前面的弯道也能被对齐", () => {
    const curve = buildLayout(track({ id: "corner-90" })).pieces[0]!;
    const input = track({ id: "corner-90" }, { id: "start", free: { x: curve.exit.x, y: curve.exit.y + 0.5, heading: curve.exit.heading } });
    expect(findMisalignments(buildLayout(input)).some((m) => m.index === 0)).toBe(true);
    const result = autoAlignTrack(input);
    expect(result.count).toBe(1);
    const aligned = buildLayout(result.track).pieces;
    expect(Math.hypot(aligned[0]!.exit.x - aligned[1]!.entry.x, aligned[0]!.exit.y - aligned[1]!.entry.y)).toBeCloseTo(0, 6);
  });

  it("模块两端都靠近起点时优先接回入口，不被来回抵消", () => {
    const input = track(
      { id: "start-120", free: { x: 0, y: 0, heading: 0 } },
      { id: "straight-full", free: { x: 123, y: 0, heading: 180 } },
    );
    const result = autoAlignTrack(input);
    const piece = buildLayout(result.track).pieces[1]!;
    expect(piece.exit.x).toBeCloseTo(0, 4);
    expect(piece.exit.y).toBeCloseTo(0, 4);
  });

  it("本来就接好的顺序拼接赛道不需要修改", () => {
    const input = track({ id: "start" }, { id: "straight-full" }, { id: "straight-full" });
    expect(findMisalignments(buildLayout(input))).toHaveLength(0);
    const result = autoAlignTrack(input);
    expect(result.count).toBe(0);
    expect(result.track).toBe(input);
  });

  it("镜像拼接的同类端（朝向差180°）算已接好，不误判成断缝", () => {
    // 两块全长直道首尾坐标重合，但第二块掉头（heading 180）让同类端相对；
    // 这属于 flip 对接的合法接缝，不能被当成需要自动对齐的断缝。
    const input = track(
      { id: "start" },
      { id: "straight-full" },
      { id: "straight-full", free: { x: 180, y: 0, heading: 180 }, flip: true },
    );
    const layout = buildLayout(input);
    // 第二块入口 (180,0) 与第一块出口 (180,0) 重合、朝向相反，是已接好的同类端
    const mis = findMisalignments(layout);
    expect(mis.every((item) => item.index !== 2)).toBe(true);
  });

  it("朝向差超出旋转步长时不强行对齐", () => {
    const input = track({ id: "start" }, { id: "straight-full", free: { x: 64, y: 3, heading: 90 } });
    expect(findMisalignments(buildLayout(input))).toHaveLength(0);
    expect(autoAlignTrack(input).track).toBe(input);
  });

  it("距离过远视为故意分开摆放，不自动拉回", () => {
    const input = track({ id: "start" }, { id: "straight-full", free: { x: 64, y: 200, heading: 0 } });
    expect(findMisalignments(buildLayout(input))).toHaveLength(0);
  });

  it("顺序拼接的模块出口偏移时也会脱离序列并对齐到附近端口", () => {
    const curve = buildLayout(track({ id: "start" }, { id: "corner-90" })).pieces[1]!;
    const baseExit = samplePiece(curve.def!, curve.entry, curve.flip, TRACK_WIDTH[5]).exit;
    const heading = normalizeAngle(15 - baseExit.heading);
    const rotated = samplePiece(curve.def!, { ...curve.entry, heading }, curve.flip, TRACK_WIDTH[5]).exit;
    const vector = { x: rotated.x - curve.entry.x, y: rotated.y - curve.entry.y };
    const sourceExit = buildLayout(track({ id: "start" }, { id: "straight-full" }, { id: "straight-full", turn: 15 })).pieces[2]!.exit;
    const free = { x: sourceExit.x - vector.x + 3, y: sourceExit.y - vector.y + 2, heading };

    const input = track(
      { id: "start" },
      { id: "straight-full" },
      { id: "straight-full", turn: 15 },
      { id: "corner-90", free },
    );
    expect(findMisalignments(buildLayout(input)).some((m) => m.index === 2 && m.end === "exit")).toBe(true);

    const result = autoAlignTrack(input);
    expect(result.count).toBeGreaterThanOrEqual(1);
    expect(findMisalignments(buildLayout(result.track))).toHaveLength(0);
  });

  it("超过检测范围的闭环尾段保持不动，避免把赛道扭成多个环", () => {
    const input = track({ id: "start", free: { x: 0, y: 0, heading: 0 } }, { id: "bank-20", free: { x: 196, y: 0, heading: 180 } });
    expect(findMisalignments(buildLayout(input))).toHaveLength(0);
    expect(autoAlignTrack(input).track).toBe(input);
  });

  it("隔了一块的直道不会被吸回起点形成整块重叠", () => {
    const input = track({ id: "start" }, { id: "straight-full" }, { id: "straight-full" });
    expect(findMisalignments(buildLayout(input))).toHaveLength(0);
    expect(autoAlignTrack(input).track).toBe(input);
  });

  it("对齐自动转向弯道时固定当前镜像并退出自动转向", () => {
    const curve = buildLayout(track({ id: "start" }, { id: "corner-90" })).pieces[1]!;
    const input = track(
      { id: "start" },
      { id: "corner-90", autoTurn: true, free: { x: curve.entry.x + 4, y: curve.entry.y + 3, heading: curve.entry.heading + 6 } },
    );
    const result = autoAlignTrack(input);
    expect(result.track.pieces[1]).toMatchObject({ flip: curve.flip, autoTurn: false });
  });

  it("连续两处错位一次全部修好", () => {
    const input = track(
      { id: "start" },
      { id: "straight-full" },
      { id: "straight-full", free: { x: 184, y: 3, heading: 8 } },
      { id: "straight-full", free: { x: 306, y: 6, heading: -6 } },
    );
    expect(findMisalignments(buildLayout(input)).length).toBeGreaterThan(0);
    const result = autoAlignTrack(input);
    expect(result.count).toBe(2);
    const pieces = buildLayout(result.track).pieces;
    expect(pieces[2]!.entry.x).toBeCloseTo(180, 4);
    expect(pieces[2]!.entry.y).toBeCloseTo(0, 4);
    expect(pieces[3]!.entry.x).toBeCloseTo(300, 4);
    expect(pieces[3]!.entry.y).toBeCloseTo(0, 4);
    expect(findMisalignments(buildLayout(result.track))).toHaveLength(0);
  });

  it("中间模块两端同时错位时一次点击修完所有接缝", () => {
    // start(0→60)、A(80→200)、B(220→340)、C 顺序拼接跟随 B。
    // A 的两端各有一处可见缝隙；B 的出口已接好，但 C 没有 free 会自动跟随 B。
    const input = track(
      { id: "start" },
      { id: "straight-full", free: { x: 80, y: 0, heading: 0 } },
      { id: "straight-full", free: { x: 220, y: 0, heading: 0 } },
      { id: "straight-full" },
    );
    const result = autoAlignTrack(input);
    const pieces = buildLayout(result.track).pieces;
    expect(Math.hypot(pieces[0]!.exit.x - pieces[1]!.entry.x, pieces[0]!.exit.y - pieces[1]!.entry.y)).toBeCloseTo(0, 4);
    expect(Math.hypot(pieces[1]!.exit.x - pieces[2]!.entry.x, pieces[1]!.exit.y - pieces[2]!.entry.y)).toBeCloseTo(0, 4);
    expect(Math.hypot(pieces[2]!.exit.x - pieces[3]!.entry.x, pieces[2]!.exit.y - pieces[3]!.entry.y)).toBeCloseTo(0, 4);
    expect(findMisalignments(buildLayout(result.track))).toHaveLength(0);
  });

  it("跨网格边界的近邻端口仍然被检测为错位", () => {
    // 起点出口在 (60, 0)；把直道入口放到 x=60+59.5（仍在 60 cm 检测范围内），
    // 它落在不同的网格桶里，空间哈希必须检查相邻桶才不会漏报。
    const input = track(
      { id: "start" },
      { id: "straight-full", free: { x: 60 + AUTO_ALIGN_DISTANCE - 0.5, y: 0, heading: 0 } },
    );
    expect(findMisalignments(buildLayout(input))).toHaveLength(1);
  });

  it("skips rows with a corrupted outline instead of throwing", () => {
    const layout = buildLayout(track(
      { id: "start" },
      { id: "straight-full", free: { x: 64, y: 3, heading: 10 } },
    ));
    for (const row of layout.pieces) {
      row.samples = { ...row.samples, outline: undefined as never };
    }
    expect(findMisalignments(layout)).toEqual([]);
  });

  it("tolerates a corrupted non-string defId before a start piece", () => {
    for (const defId of [null, undefined, 123, {}, []]) {
      const bad = { ...createPiece("straight-full", { uid: "bad", free: { x: 3, y: 4, heading: 0 } }), defId } as never;
      const input = { ...createTrack(), pieces: [bad, createPiece("start")] };
      expect(() => findMisalignments(buildLayout(input))).not.toThrow();
      expect(() => autoAlignTrack(input)).not.toThrow();
    }
  });

  it("tolerates a malformed free container on pieces", () => {
    for (const free of [42, "bad", true, {}, []]) {
      const bad = { ...createPiece("straight-full", { free: { x: 64, y: 3, heading: 10 } }), free } as never;
      const input = { ...createTrack(), pieces: [createPiece("start"), bad] };
      expect(() => autoAlignTrack(input)).not.toThrow();
    }
  });

  it("仅目录定义的起点才作为不可移动的锚点", () => {
    const base = getPieceDef("straight-full")!;
    const rampDef: PieceDef = { ...base, id: "start-ramp", name: "起步引出道" };
    const lookup = (id: string) => (id === rampDef.id ? rampDef : getPieceDef(id));
    const input = {
      ...createTrack(),
      pieces: [createPiece(rampDef.id, { free: { x: 64, y: 3, heading: 10 } }), createPiece("straight-full", { free: { x: 200, y: 0, heading: 0 } })],
    };

    const layout = buildLayout(input, lookup);
    const targets = findMisalignments(layout).map((item) => item.index);
    expect(targets).toContain(0);
  });
});
