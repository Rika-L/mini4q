import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "./model/factory";
import type { Piece } from "./model/types";
import { trackSchema } from "./model/schema";
import { buildLayout } from "./geom/layout";
import { clearTrack, duplicatePieces, findPiece, insertPiece, mergePiecePatches, pastePieces, removePiece, removePieces, rotatePiece, rotatePieces, rotateTrack, sanitizePiecePatch, toggleFlip, translatePieces, updatePiece, updatePieces, type PiecePatch } from "./edit";

const NOW = new Date("2026-12-08T08:00:00.000Z");
const context = { now: NOW };

describe("mergePiecePatches", () => {
  it("sanitizePiecePatch 丢弃会污染编辑状态的非法字段", () => {
    expect(sanitizePiecePatch({
      uid: "caller-uid",
      turn: Number.NaN,
      defId: "",
      flip: 1,
      reverse: "yes",
      autoTurn: null,
      free: { x: 1, y: Number.POSITIVE_INFINITY, heading: 0 },
    } as never)).toEqual({});

    expect(sanitizePiecePatch({
      uid: "caller-uid",
      turn: 15,
      defId: "corner-90",
      flip: true,
      reverse: false,
      autoTurn: true,
      free: { x: 1, y: 2, heading: 30 },
    } as never)).toEqual({
      turn: 15,
      defId: "corner-90",
      flip: true,
      reverse: false,
      autoTurn: true,
      free: { x: 1, y: 2, heading: 30 },
    });
  });

  it("merges sanitized patches in order and keeps the last valid value", () => {
    expect(mergePiecePatches([
      { turn: 10, uid: "ignored", flip: false } as never,
      { turn: 20, flip: true, reverse: 1 } as never,
      { turn: Number.NaN, defId: "" } as never,
    ])).toEqual({ turn: 20, flip: true });
  });

  it("returns an empty patch when nothing valid remains", () => {
    expect(mergePiecePatches([])).toEqual({});
    expect(mergePiecePatches([{ uid: "ignored", turn: Number.NaN } as never])).toEqual({});
  });
});

function build(...ids: string[]) {
  const track = createTrack({ name: "测试", startDefId: "start" });
  let result = track;
  for (const id of ids) result = insertPiece(result, id)!.track;
  return result;
}

describe("insertPiece", () => {
  it("没有选中模块时追加到末尾", () => {
    const track = build("straight-full");
    const result = insertPiece(track, "corner-90", null, {}, context)!;
    expect(result.track.pieces.map((p) => p.defId)).toEqual(["start", "straight-full", "corner-90"]);
    expect(result.piece.uid).toBe(result.track.pieces[2].uid);
    expect(result.track.updatedAt).toBe(NOW.toISOString());
    expect(result.track.createdAt).toBe(track.createdAt);
  });

  it("有选中模块时插在它后面", () => {
    const track = build("straight-full", "straight-full");
    const result = insertPiece(track, "corner-90", track.pieces[1].uid)!;
    expect(result.track.pieces.map((p) => p.defId)).toEqual(["start", "straight-full", "corner-90", "straight-full"]);
  });

  it("插入位置不存在时返回 null", () => {
    const track = build();
    expect(insertPiece(track, "corner-90", "no-such-uid")).toBeNull();
  });

  it("不修改原赛道", () => {
    const track = build("straight-full");
    insertPiece(track, "corner-90");
    expect(track.pieces).toHaveLength(2);
  });

  it("模板 partial 自带 uid 时新模块仍获得独立标识", () => {
    const track = build("straight-full");
    const templateUid = track.pieces[1]!.uid;
    const result = insertPiece(track, "corner-90", null, { uid: templateUid }, context)!;
    expect(result.piece.uid).not.toBe(templateUid);
    expect(new Set(result.track.pieces.map((piece) => piece.uid)).size).toBe(result.track.pieces.length);
    expect(trackSchema.safeParse(result.track).success).toBe(true);
  });

  it("ignores a template defId and keeps the requested piece type", () => {
    const track = build("straight-full");
    const result = insertPiece(track, "corner-90", null, {
      defId: "no-such-piece",
    } as Partial<Piece>, context)!;
    expect(result.piece.defId).toBe("corner-90");
    expect(result.track.pieces.map((piece) => piece.defId)).toEqual([
      "start",
      "straight-full",
      "corner-90",
    ]);
  });
});

describe("removePiece", () => {
  it("删除指定模块", () => {
    const track = build("straight-full", "corner-90");
    const result = removePiece(track, track.pieces[1].uid, context);
    expect(result.pieces.map((p) => p.defId)).toEqual(["start", "corner-90"]);
  });

  it("首件（起点）也可以删除", () => {
    const track = build("straight-full");
    const result = removePiece(track, track.pieces[0].uid, context);
    expect(result.pieces.map((p) => p.defId)).toEqual(["straight-full"]);
    expect(result).not.toBe(track);
  });

  it("删除唯一模块后得到空画布", () => {
    const track = build();
    expect(removePiece(track, track.pieces[0].uid, context).pieces).toEqual([]);
  });

  it("模块不存在时原样返回", () => {
    const track = build();
    expect(removePiece(track, "no-such-uid")).toBe(track);
  });

  it("删除中间模块后，后面的模块留在原地，不自动补位", () => {
    const track = build("straight-full", "straight-full", "straight-full");
    const before = buildLayout(track).pieces[2]!.entry;
    const result = removePiece(track, track.pieces[1].uid, context);
    const after = buildLayout(result).pieces[1]!.entry;
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(after.heading).toBeCloseTo(before.heading, 6);
    expect(result.pieces[1].free).toBeDefined();
  });

  it("被固定模块的转角为 undefined/非有限值时，落位朝向保持有限", () => {
    for (const turn of [undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      const track = build("straight-full", "straight-full", "straight-full");
      track.pieces[2] = { ...track.pieces[2]!, turn } as typeof track.pieces[number];
      const result = removePiece(track, track.pieces[1]!.uid, context);
      const free = result.pieces[1]!.free!;
      expect(Number.isFinite(free.heading)).toBe(true);
      expect(buildLayout(result).pieces[1]!.entry.heading).toBeCloseTo(0, 6);
    }
  });

  it("删除后缺口两侧留有明显间隙", () => {
    const track = build("straight-full", "straight-full", "straight-full");
    const result = removePiece(track, track.pieces[1].uid, context);
    const layout = buildLayout(result);
    expect(layout.pieces[1]!.joint.gap).toBeGreaterThan(10);
  });

  it("删除末尾模块时不会固定其他模块", () => {
    const track = build("straight-full", "straight-full");
    const result = removePiece(track, track.pieces[2].uid, context);
    expect(result.pieces[1].free).toBeUndefined();
  });
});

describe("removePieces", () => {
  it("非连续多选删除后，夹在两个被删模块之间的模块留在原地", () => {
    const track = build("straight-full", "straight-full", "straight-full", "straight-full");
    const before = buildLayout(track).pieces.map((piece) => piece.entry);
    const survivor = track.pieces[2]!;
    const result = removePieces(track, new Set([track.pieces[1]!.uid, track.pieces[3]!.uid]), context);
    const after = buildLayout(result).pieces;
    const pinned = after.find((piece) => piece.piece.uid === survivor.uid)!;
    expect(pinned.entry.x).toBeCloseTo(before[2]!.x, 6);
    expect(pinned.entry.y).toBeCloseTo(before[2]!.y, 6);
    expect(pinned.entry.heading).toBeCloseTo(before[2]!.heading, 6);
    expect(pinned.piece.free).toBeDefined();
    expect(result.updatedAt).toBe(NOW.toISOString());
  });

  it("删除首件与中间模块后，原先的第二个模块仍留在原地", () => {
    const track = build("straight-full", "straight-full", "straight-full");
    const before = buildLayout(track).pieces.map((piece) => piece.entry);
    const survivor = track.pieces[1]!;
    const result = removePieces(track, new Set([track.pieces[0]!.uid, track.pieces[2]!.uid]), context);
    const after = buildLayout(result).pieces;
    const pinned = after.find((piece) => piece.piece.uid === survivor.uid)!;
    expect(pinned.entry.x).toBeCloseTo(before[1]!.x, 6);
    expect(pinned.entry.y).toBeCloseTo(before[1]!.y, 6);
  });

  it("连续多选删除仍只固定选区之后的第一个模块", () => {
    const track = build("straight-full", "straight-full", "straight-full");
    const before = buildLayout(track).pieces.map((piece) => piece.entry);
    const result = removePieces(track, new Set([track.pieces[1]!.uid, track.pieces[2]!.uid]), context);
    expect(result.pieces).toHaveLength(2);
    expect(result.pieces[0]!.free).toBeUndefined();
    expect(result.pieces[1]!.free).toBeDefined();
    const after = buildLayout(result).pieces;
    expect(after[0]!.entry.x).toBeCloseTo(before[0]!.x, 6);
    expect(after[1]!.entry.x).toBeCloseTo(before[3]!.x, 6);
  });

  it("空选区或不存在的 uid 原样返回赛道", () => {
    const track = build("straight-full");
    expect(removePieces(track, new Set(), context)).toBe(track);
    expect(removePieces(track, new Set(["no-such-uid"]), context)).toBe(track);
  });

  it("被固定模块的转角损坏时，按原有入口朝向固定而不是归零", () => {
    const track = build("corner-90", "straight-full", "straight-full");
    const pieces = [...track.pieces];
    pieces[2] = { ...pieces[2]!, turn: Number.NaN };
    const damaged = { ...track, pieces };
    const before = buildLayout(damaged).pieces[2]!;
    expect(before.entry.heading).toBeCloseTo(90, 6);

    const result = removePieces(damaged, new Set([pieces[1]!.uid]), context);
    const pinned = result.pieces.find((piece) => piece.uid === pieces[2]!.uid)!;
    expect(pinned.free).toBeDefined();
    expect(pinned.free!.heading).toBeCloseTo(before.entry.heading, 6);
  });
});

describe("rotatePiece", () => {
  it("顺旋减少转角，逆旋增加转角", () => {
    const track = build("straight-full");
    const uid = track.pieces[1].uid;
    expect(rotatePiece(track, uid, -15).pieces[1].turn).toBe(-15);
    expect(rotatePiece(track, uid, 30).pieces[1].turn).toBe(30);
  });

  it("转角保持在 (-180, 180] 之间", () => {
    const track = build("straight-full");
    const uid = track.pieces[1].uid;
    const once = rotatePiece(track, uid, 180);
    expect(once.pieces[1].turn).toBe(180);
    const twice = rotatePiece(once, uid, 15);
    expect(twice.pieces[1].turn).toBe(-165);
  });

  it("只改动目标模块", () => {
    const track = build("straight-full", "straight-full");
    const result = rotatePiece(track, track.pieces[2].uid, 15);
    expect(result.pieces[1].turn).toBe(0);
    expect(result.pieces[2].turn).toBe(15);
  });

  it("整圈旋转不产生新赛道，与批量旋转口径一致", () => {
    const track = build("straight-full");
    const uid = track.pieces[1].uid;
    expect(rotatePiece(track, uid, 360)).toBe(track);
    expect(rotatePiece(track, uid, -720)).toBe(track);
    expect(rotatePiece(track, uid, 375).pieces[1].turn).toBe(15);
  });
});

describe("toggleFlip 与 updatePiece", () => {
  it("切换镜像", () => {
    const track = build("corner-90");
    const uid = track.pieces[1].uid;
    expect(toggleFlip(track, uid).pieces[1].flip).toBe(true);
    expect(toggleFlip(toggleFlip(track, uid), uid).pieces[1].flip).toBe(false);
  });

  it("镜像不存在的模块不产生新赛道", () => {
    const track = build("straight-full");
    expect(toggleFlip(track, "missing-uid")).toBe(track);
  });

  it("自动转向弯道镜像后形状真的改变，而不是被自动转向覆盖", () => {
    const base = build();
    const track = insertPiece(base, "corner-90", null, { autoTurn: true })!.track;
    const uid = track.pieces[1].uid;
    const before = buildLayout(track).pieces[1]!;
    const flipped = toggleFlip(track, uid, context);
    const after = buildLayout(flipped).pieces[1]!;
    expect(flipped.pieces[1]).toMatchObject({ autoTurn: false, flip: !before.flip });
    expect(after.exit.y).toBeCloseTo(-before.exit.y, 6);
    expect(after.exit.heading).toBeCloseTo(-before.exit.heading, 6);
  });

  it("自动转向弯道按解析后的镜像翻转，而不是按存储的镜像", () => {
    const base = createTrack();
    const track = {
      ...base,
      pieces: [
        createPiece("straight-full", { free: { x: 300, y: -100, heading: 0 } }),
        createPiece("start", { free: { x: 100, y: 0, heading: 0 } }),
        createPiece("corner-90", { free: { x: 100, y: 0, heading: 0 }, autoTurn: true }),
      ],
    };
    const uid = track.pieces[2]!.uid;
    const resolvedFlip = buildLayout(track).pieces[2]!.flip;
    expect(resolvedFlip).toBe(true);
    expect(track.pieces[2]!.flip).toBe(false);

    const flipped = toggleFlip(track, uid, context);
    expect(flipped.pieces[2]!.flip).toBe(!resolvedFlip);
    expect(buildLayout(flipped).pieces[2]!.flip).toBe(false);
  });

  it("手动镜像固定方向的弯道只翻转 flip", () => {
    const base = build();
    const track = insertPiece(base, "corner-90", null, { autoTurn: false })!.track;
    const result = toggleFlip(track, track.pieces[1].uid, context);
    expect(result.pieces[1]).toMatchObject({ autoTurn: false, flip: true });
  });

  it("updatePiece 合并属性", () => {
    const track = build("corner-90");
    const result = updatePiece(track, track.pieces[1].uid, { turn: 45 });
    expect(result.pieces[1]).toMatchObject({ turn: 45, flip: false });
  });

  it("updatePiece 无实际变化时保留赛道引用", () => {
    const track = build("corner-90");
    const uid = track.pieces[1]!.uid;
    expect(updatePiece(track, uid, { turn: track.pieces[1]!.turn }, context)).toBe(track);
    expect(updatePiece(track, "missing-uid", { turn: 45 }, context)).toBe(track);
    expect(updatePiece(track, uid, { turn: 45 }, context)).not.toBe(track);
  });

  it("updatePiece 忽略补丁对象原型链上的属性", () => {
    const track = build("corner-90");
    const uid = track.pieces[1]!.uid;
    const patch = Object.create({ turn: 45 });
    expect(updatePiece(track, uid, patch, context)).toBe(track);
  });

  it("updatePiece/updatePieces 忽略损坏的 defId 补丁，避免目录查询抛错", () => {
    const track = build("straight-full");
    const uid = track.pieces[1]!.uid;
    const corruptDefIds = [null, undefined, 123, {}, []] as unknown as string[];
    for (const defId of corruptDefIds) {
      const patch = { defId } as PiecePatch;
      expect(updatePiece(track, uid, patch, context)).toBe(track);
      expect(updatePieces(track, [[uid, patch]], context)).toBe(track);
    }
    expect(() => buildLayout(updatePiece(track, uid, { defId: 123 } as never, context))).not.toThrow();
    expect(updatePiece(track, uid, { defId: "corner-90" }, context).pieces[1]!.defId).toBe("corner-90");
  });

  it("updatePiece 忽略损坏的转角，避免布局朝向变成 NaN", () => {
    const track = build("straight-full");
    const uid = track.pieces[1]!.uid;
    for (const turn of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(updatePiece(track, uid, { turn } as PiecePatch, context)).toBe(track);
    }
    const layout = buildLayout(track);
    for (const piece of layout.pieces) {
      expect(Number.isFinite(piece.entry.heading)).toBe(true);
      expect(Number.isFinite(piece.exit.heading)).toBe(true);
    }
  });

  it("updatePiece/updatePieces 忽略损坏的布尔标志", () => {
    const track = build("corner-90");
    const uid = track.pieces[1]!.uid;
    for (const key of ["flip", "reverse", "autoTurn"] as const) {
      for (const value of [1, "yes", null, undefined] as unknown as boolean[]) {
        const patch = { [key]: value } as PiecePatch;
        expect(updatePiece(track, uid, patch, context)).toBe(track);
        expect(updatePieces(track, [[uid, patch]], context)).toBe(track);
      }
    }
  });

  it("equivalent fresh free pose is treated as a no-op", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start", { free: { x: 10, y: 20, heading: 30 } })],
    };
    const uid = track.pieces[0]!.uid;
    const patch = { free: { x: 10, y: 20, heading: 30 } };
    expect(updatePiece(track, uid, patch, context)).toBe(track);
    expect(updatePieces(track, [[uid, patch]], context)).toBe(track);
    expect(updatePiece(track, uid, { free: { x: 10, y: 20, heading: 31 } }, context)).not.toBe(track);
  });

  it("updatePiece/updatePieces 忽略非有限或畸形 free 补丁", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start", { free: { x: 10, y: 20, heading: 30 } })],
    };
    const uid = track.pieces[0]!.uid;
    const badFree = [
      { x: Number.NaN, y: 20, heading: 30 },
      { x: 10, y: Number.POSITIVE_INFINITY, heading: 30 },
      { x: 10, y: 20, heading: Number.NEGATIVE_INFINITY },
      42,
      "bad",
    ];
    for (const free of badFree) {
      expect(updatePiece(track, uid, { free } as never, context)).toBe(track);
      expect(updatePieces(track, [[uid, { free } as never]], context)).toBe(track);
    }
  });

  it("duplicate uid edits only affect the piece findPiece resolves", () => {
    const base = createTrack({ startDefId: "start" });
    const duplicateUid = "duplicate-uid";
    const track = {
      ...base,
      pieces: [
        { ...createPiece("start"), uid: duplicateUid },
        { ...createPiece("straight-full"), uid: duplicateUid },
      ],
    };
    expect(findPiece(track, duplicateUid)?.defId).toBe("start");

    const updated = updatePiece(track, duplicateUid, { turn: 30 }, context);
    expect(updated.pieces.map((piece) => piece.turn)).toEqual([30, 0]);
    expect(toggleFlip(track, duplicateUid, context).pieces.map((piece) => piece.flip)).toEqual([true, false]);
    expect(rotatePiece(track, duplicateUid, 30, context).pieces.map((piece) => piece.turn)).toEqual([30, 0]);
  });
});

describe("updatePieces", () => {
  it("一次提交多个 uid 的补丁", () => {
    const track = build("straight-full", "corner-90");
    const [first, second] = track.pieces;
    const result = updatePieces(
      track,
      [[first!.uid, { turn: 30 }], [second!.uid, { flip: true }]],
      context,
    );
    expect(result.pieces[0]).toMatchObject({ turn: 30 });
    expect(result.pieces[1]).toMatchObject({ flip: true });
    expect(result.updatedAt).toBe(NOW.toISOString());
    expect(track.pieces[0]!.turn).not.toBe(30);
  });

  it("同一 uid 重复补丁按后来的覆盖", () => {
    const track = build("straight-full");
    const uid = track.pieces[0]!.uid;
    const result = updatePieces(track, [[uid, { turn: 30 }], [uid, { flip: true }]], context);
    expect(result.pieces[0]).toMatchObject({ turn: 30, flip: true });
  });

  it("空补丁或不存在的 uid 原样返回", () => {
    const track = build("straight-full");
    expect(updatePieces(track, [], context)).toBe(track);
    expect(updatePieces(track, [["no-such-uid", { turn: 30 }]], context)).toBe(track);
  });

  it("补丁值与现状相同则不提交新赛道，避免产生空撤销步", () => {
    const track = build("straight-full");
    const uid = track.pieces[0]!.uid;
    const current = track.pieces[0]!;
    expect(updatePieces(track, [[uid, { turn: current.turn, flip: current.flip }]], context)).toBe(track);
  });

  it("ignores patch properties inherited from the prototype", () => {
    const track = build("straight-full");
    const uid = track.pieces[0]!.uid;
    const inheritedPatch: PiecePatch = Object.create({ turn: 45 });
    expect(updatePieces(track, [[uid, inheritedPatch]], context)).toBe(track);
  });

  it("updatePieces 忽略损坏的转角，与 updatePiece 行为一致", () => {
    const track = build("straight-full");
    const uid = track.pieces[1]!.uid;
    for (const turn of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const patch = { turn } as PiecePatch;
      expect(updatePieces(track, [[uid, patch]], context)).toBe(track);
      expect(updatePiece(track, uid, patch, context)).toBe(track);
    }
    const layout = buildLayout(track);
    for (const piece of layout.pieces) {
      expect(Number.isFinite(piece.entry.heading)).toBe(true);
      expect(Number.isFinite(piece.exit.heading)).toBe(true);
    }
  });

  it("与 updatePiece 共用判重口径：无变化与原型链补丁行为一致", () => {
    const track = build("straight-full");
    const uid = track.pieces[0]!.uid;
    const current = track.pieces[0]!;
    const noOp: PiecePatch = { turn: current.turn, flip: current.flip };
    const inherited: PiecePatch = Object.create({ turn: 45 });
    for (const patch of [noOp, inherited]) {
      expect(updatePieces(track, [[uid, patch]], context)).toBe(updatePiece(track, uid, patch, context));
    }
  });

  it("损坏补丁自带的 uid 不改写模块身份，其他字段照常生效", () => {
    const track = build("straight-full");
    const uid = track.pieces[0]!.uid;
    const patch = { uid: "hacked", turn: 30 } as PiecePatch;
    expect(updatePiece(track, uid, patch, context)).toStrictEqual(updatePieces(track, [[uid, patch]], context));
    const result = updatePiece(track, uid, patch, context);
    expect(result.pieces[0]!.uid).toBe(uid);
    expect(result.pieces[0]!.turn).toBe(30);
    expect(updatePiece(track, uid, { uid: "hacked" } as PiecePatch, context)).toBe(track);
  });
});

describe("duplicatePieces / pastePieces", () => {
  it("损坏的自由位姿不会复制到新模块", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const piece = { ...createPiece("straight-full"), free: { x: bad, y: 10, heading: bad } };
      const track = { ...createTrack(), pieces: [piece] };
      const duplicate = duplicatePieces(track, new Set([piece.uid]), context)!;
      const pasted = pastePieces(track, [piece], null, context)!;
      for (const clone of [duplicate.track.pieces[1]!, pasted.pieces[0]!]) {
        expect(clone.uid).not.toBe(piece.uid);
        expect(Number.isFinite(clone.free!.x)).toBe(true);
        expect(Number.isFinite(clone.free!.y)).toBe(true);
        expect(Number.isFinite(clone.free!.heading)).toBe(true);
        expect(clone.free).toEqual({ x: 0, y: 10, heading: 0 });
      }
      // 原模块与传入的剪贴板对象不被就地修改
      expect(piece.free).toEqual({ x: bad, y: 10, heading: bad });
    }
  });

  it("复制粘贴保留有限的小数转角，不把旋转后的模块角度截断", () => {
    const piece = createPiece("straight-full", {
      turn: 7.5,
      free: { x: 10, y: 20, heading: 15 },
    });
    const track = { ...createTrack(), pieces: [piece] };
    const duplicate = duplicatePieces(track, new Set([piece.uid]), context)!;
    const pasted = pastePieces(track, [piece], null, context)!;

    for (const clone of [duplicate.track.pieces[1]!, pasted.pieces[0]!]) {
      expect(clone.turn).toBe(7.5);
      expect(clone.free).toEqual({ x: 10, y: 20, heading: 15 });
    }
  });
});

describe("clearTrack", () => {
  it("清空后得到空画布", () => {
    const track = build("straight-full", "corner-90", "wave");
    const result = clearTrack(track, context);
    expect(result.pieces).toEqual([]);
    expect(result.name).toBe(track.name);
    expect(result.updatedAt).toBe(NOW.toISOString());
  });

  it("已经是空画布时原样返回", () => {
    const track = createTrack();
    expect(clearTrack(track)).toBe(track);
  });

  it("只有起点时清空也会删除起点", () => {
    expect(clearTrack(build(), context).pieces).toEqual([]);
  });

  it("非法时间戳回退到当前时间，不抛 RangeError", () => {
    const track = build("straight-full");
    const invalid = new Date(Number.NaN);
    for (const result of [
      insertPiece(track, "corner-90", null, {}, { now: invalid })!.track,
      removePiece(track, track.pieces[1].uid, { now: invalid }),
      updatePiece(track, track.pieces[1].uid, { turn: 45 }, { now: invalid }),
      clearTrack(track, { now: invalid }),
    ]) {
      expect(Number.isNaN(Date.parse(result.updatedAt))).toBe(false);
    }
  });

  it("非 Date 时间戳回退到当前时间，不抛 TypeError", () => {
    const track = build("straight-full");
    for (const bad of ["2026-12-08T08:00:00.000Z", 1234567890, {}, []]) {
      const context = { now: bad as never };
      expect(() => insertPiece(track, "corner-90", null, {}, context)).not.toThrow();
      expect(() => removePiece(track, track.pieces[1].uid, context)).not.toThrow();
      expect(() => updatePiece(track, track.pieces[1].uid, { turn: 45 }, context)).not.toThrow();
      expect(() => clearTrack(track, context)).not.toThrow();
      const result = clearTrack(track, context);
      expect(Number.isNaN(Date.parse(result.updatedAt))).toBe(false);
    }
  });
});

describe("rotateTrack", () => {
  it("绕起点旋转所有顺序拼接模块和自由摆放模块", () => {
    const base = insertPiece(build("straight-full"), "corner-90")!.track;
    const withFree = insertPiece(base, "straight-full", null, { free: { x: 100, y: 40, heading: 30 } })!.track;
    const before = buildLayout(withFree).pieces;

    const afterTrack = rotateTrack(withFree, 90, context);
    const after = buildLayout(afterTrack).pieces;

    for (let index = 0; index < before.length; index++) {
      expect(after[index]!.entry.x).toBeCloseTo(-before[index]!.entry.y, 6);
      expect(after[index]!.entry.y).toBeCloseTo(before[index]!.entry.x, 6);
      expect(after[index]!.entry.heading - before[index]!.entry.heading).toBeCloseTo(90, 6);
    }

    const free = afterTrack.pieces[3]!.free!;
    expect(free.x).toBeCloseTo(-40, 6);
    expect(free.y).toBeCloseTo(100, 6);
    expect(free.heading).toBeCloseTo(120, 6);
    expect(afterTrack.updatedAt).toBe(NOW.toISOString());
  });

  it("首件已自由摆放时绕原点旋转位置，而不是只改转角", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start", { free: { x: 100, y: 0, heading: 30 } }),
        createPiece("straight-full", { free: { x: 200, y: 0, heading: 0 } }),
      ],
    };
    const before = buildLayout(track).pieces;

    const rotated = rotateTrack(track, 90, context);
    const after = buildLayout(rotated).pieces;

    expect(after[0]!.entry.x).toBeCloseTo(0, 6);
    expect(after[0]!.entry.y).toBeCloseTo(100, 6);
    expect(after[0]!.entry.heading - before[0]!.entry.heading).toBeCloseTo(90, 6);
    expect(after[1]!.entry.x).toBeCloseTo(0, 6);
    expect(after[1]!.entry.y).toBeCloseTo(200, 6);
    expect(rotated.pieces[0]!.turn).toBe(track.pieces[0]!.turn);
    expect(rotated.updatedAt).toBe(NOW.toISOString());
  });

  it("零度不产生新赛道", () => {
    const track = build("straight-full");
    expect(rotateTrack(track, 0)).toBe(track);
    expect(rotateTrack(track, 360)).toBe(track);
    expect(rotateTrack(track, -720)).toBe(track);
  });

  it("自由位姿含非有限坐标时旋转不产生 NaN 位置", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const track = {
        ...createTrack(),
        pieces: [createPiece("start", { free: { x: bad, y: 10, heading: 0 } }), createPiece("straight-full")],
      };
      const rotated = rotateTrack(track, 90);
      for (const piece of rotated.pieces) {
        if (!piece.free) continue;
        expect(Number.isFinite(piece.free.x)).toBe(true);
        expect(Number.isFinite(piece.free.y)).toBe(true);
      }
    }
  });
});

describe("translatePieces", () => {
  it("非法位移不改变赛道，也不产生新引用", () => {
    const track = build("straight-full");
    const uids = new Set(track.pieces.map((piece) => piece.uid));
    for (const [dx, dy] of [[Number.NaN, 1], [1, Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY, 0]]) {
      expect(translatePieces(track, uids, dx, dy, context)).toBe(track);
    }
  });

  it("选区不包含任何模块时不产生空撤销步", () => {
    const track = build("straight-full");
    expect(translatePieces(track, new Set(["no-such-uid"]), 10, 0, context)).toBe(track);
  });

  it("自由位姿含非有限坐标时平移不产生 NaN 位置", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const track = {
        ...createTrack(),
        pieces: [createPiece("straight-full", { free: { x: bad, y: 10, heading: 30 } })],
      };
      const result = translatePieces(track, new Set([track.pieces[0]!.uid]), 5, 7, context);
      const free = result.pieces[0]!.free!;
      expect(Number.isFinite(free.x)).toBe(true);
      expect(Number.isFinite(free.y)).toBe(true);
      expect(free.x).toBe(5);
      expect(free.y).toBe(17);
      expect(free.heading).toBe(30);
    }
  });

  it("极大有限坐标平移溢出时仍保持有限坐标", () => {
    const max = Number.MAX_VALUE;
    const track = {
      ...createTrack(),
      pieces: [createPiece("straight-full", { free: { x: max, y: -max, heading: 30 } })],
    };
    const result = translatePieces(track, new Set([track.pieces[0]!.uid]), max, -max, context);
    const free = result.pieces[0]!.free!;
    expect(Number.isFinite(free.x)).toBe(true);
    expect(Number.isFinite(free.y)).toBe(true);
    expect(free.x).toBe(max);
    expect(free.y).toBe(-max);
    expect(free.heading).toBe(30);
  });

  it("平移自动转向弯道时固定布局解析出的镜像，避免形状翻转", () => {
    // A 是挡在左弯路径上的自由直道，B 是起点，C 是接在起点后的自动转向弯道。
    // 布局时 C 因左侧与 A 重叠而解析为右弯（flip=true）。
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("straight-full", { free: { x: 260, y: 60, heading: 0 } }),
        createPiece("start", { free: { x: 200, y: 0, heading: 0 } }),
        createPiece("corner-90", { autoTurn: true }),
      ],
    };
    const before = buildLayout(track).pieces[2]!;
    expect(before.flip).toBe(true);
    const result = translatePieces(track, new Set([track.pieces[2]!.uid]), 5, 7, context);
    expect(result.pieces[2]).toMatchObject({ autoTurn: false, flip: true });
    const after = buildLayout(result).pieces[2]!;
    expect(after.exit.x).toBeCloseTo(before.exit.x + 5, 6);
    expect(after.exit.y).toBeCloseTo(before.exit.y + 7, 6);
  });
});

describe("rotatePieces", () => {
  it("整圈旋转不产生新赛道", () => {
    const track = build("straight-full");
    const uids = new Set(track.pieces.map((piece) => piece.uid));
    for (const delta of [0, 360, -720]) {
      expect(rotatePieces(track, uids, delta, context)).toBe(track);
    }
  });

  it("自由位姿含非有限坐标时批量旋转不产生 NaN 位置", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const track = {
        ...createTrack(),
        pieces: [createPiece("start", { free: { x: 10, y: 0, heading: 0 } }), createPiece("straight-full", { free: { x: bad, y: 20, heading: 0 } })],
      };
      const uids = new Set(track.pieces.map((piece) => piece.uid));
      const rotated = rotatePieces(track, uids, 90);
      for (const piece of rotated.pieces) {
        if (!piece.free) continue;
        expect(Number.isFinite(piece.free.x)).toBe(true);
        expect(Number.isFinite(piece.free.y)).toBe(true);
      }
    }
  });
  it("极大有限坐标批量绕轴旋转时仍保持有限坐标", () => {
    const max = Number.MAX_VALUE;
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start", { free: { x: 1, y: 0, heading: 0 } }),
        createPiece("straight-full", { free: { x: max, y: -max, heading: 0 } }),
      ],
    };
    const uids = new Set(track.pieces.map((piece) => piece.uid));
    const rotated = rotatePieces(track, uids, 45, context);
    for (const piece of rotated.pieces) {
      if (!piece.free) continue;
      expect(Number.isFinite(piece.free.x)).toBe(true);
      expect(Number.isFinite(piece.free.y)).toBe(true);
    }
  });

  it("极大有限坐标绕轴旋转时仍保持有限坐标", () => {
    const max = Number.MAX_VALUE;
    const track = {
      ...createTrack(),
      pieces: [createPiece("straight-full", { free: { x: max, y: max, heading: 30 } })],
    };
    const rotated = rotateTrack(track, 45, context);
    const free = rotated.pieces[0]!.free!;
    expect(Number.isFinite(free.x)).toBe(true);
    expect(Number.isFinite(free.y)).toBe(true);
  });
});

describe("清空赛道不保留任何模块", () => {
  it("起点被自由拖动后清空仍删除全部模块", () => {
    const base = createTrack({ startDefId: "start" });
    const track = {
      ...base,
      pieces: [
        { ...base.pieces[0]!, free: { x: 500, y: 300, heading: 90 } },
        createPiece("straight-full"),
      ],
    };
    const cleared = clearTrack(track, context);
    expect(cleared.pieces).toEqual([]);
    expect(buildLayout(cleared).pieces).toEqual([]);
  });
});

describe("S1105 insertPiece sanitizes template pose", () => {
  it("ignores malformed free template and keeps a finite layout entry", () => {
    const base = createTrack({ startDefId: "start" });
    const result = insertPiece(base, "straight-full", null, {
      free: { x: Number.NaN, y: Number.POSITIVE_INFINITY, heading: Number.NaN },
    });
    expect(result).not.toBeNull();
    expect(result!.piece.free).toEqual({ x: 0, y: 0, heading: 0 });
    const laidOut = buildLayout(result!.track).pieces[1]!;
    expect(Number.isFinite(laidOut.entry.x)).toBe(true);
    expect(Number.isFinite(laidOut.entry.y)).toBe(true);
    expect(Number.isFinite(laidOut.entry.heading)).toBe(true);
  });
});
