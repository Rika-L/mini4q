import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "./model/factory";
import { buildLayout } from "./geom/layout";
import { clearTrack, insertPiece, removePiece, rotatePiece, rotateTrack, toggleFlip, updatePiece } from "./edit";

const NOW = new Date("2026-12-08T08:00:00.000Z");
const context = { now: NOW };

function build(...ids: string[]) {
  const track = createTrack({ name: "测试" });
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
});

describe("removePiece", () => {
  it("删除指定模块", () => {
    const track = build("straight-full", "corner-90");
    const result = removePiece(track, track.pieces[1].uid, context);
    expect(result.pieces.map((p) => p.defId)).toEqual(["start", "corner-90"]);
  });

  it("不能删除起点", () => {
    const track = build("straight-full");
    expect(removePiece(track, track.pieces[0].uid)).toBe(track);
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
});

describe("toggleFlip 与 updatePiece", () => {
  it("切换镜像", () => {
    const track = build("corner-90");
    const uid = track.pieces[1].uid;
    expect(toggleFlip(track, uid).pieces[1].flip).toBe(true);
    expect(toggleFlip(toggleFlip(track, uid), uid).pieces[1].flip).toBe(false);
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
});

describe("clearTrack", () => {
  it("只保留起点", () => {
    const track = build("straight-full", "corner-90", "wave");
    const result = clearTrack(track, context);
    expect(result.pieces.map((p) => p.defId)).toEqual(["start"]);
    expect(result.name).toBe(track.name);
    expect(result.updatedAt).toBe(NOW.toISOString());
  });

  it("已经只有起点时原样返回", () => {
    const track = build();
    expect(clearTrack(track)).toBe(track);
  });

  it("顺旋过起点后，清空会把起点转回复位", () => {
    const track = rotatePiece(build(), build().pieces[0].uid, 15);
    expect(clearTrack(track).pieces[0].turn).toBe(0);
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

  it("零度不产生新赛道", () => {
    const track = build("straight-full");
    expect(rotateTrack(track, 0)).toBe(track);
  });
});

describe("清空赛道时起点复位", () => {
  it("起点被自由拖动后清空会回到原点", () => {
    const base = createTrack();
    const track = {
      ...base,
      pieces: [
        { ...base.pieces[0]!, free: { x: 500, y: 300, heading: 90 } },
        createPiece("straight-full"),
      ],
    };
    const cleared = clearTrack(track, context);
    expect(cleared.pieces).toHaveLength(1);
    expect(cleared.pieces[0]!.free).toBeUndefined();
    expect(cleared.pieces[0]!.turn).toBe(0);
    const entry = buildLayout(cleared).pieces[0]!.entry;
    expect(entry.x).toBe(0);
    expect(entry.y).toBe(0);
    expect(entry.heading).toBe(0);
  });
});
