import { beforeEach, describe, expect, it } from "vitest";
import { createTrack, createPiece } from "@/core/model/factory";
import { buildLayout } from "@/core/geom/layout";
import { useEditorStore } from "./editor-store";

function setup() {
  const base = createTrack();
  useEditorStore.getState().setTrack({
    ...base,
    pieces: [
      base.pieces[0]!,
      createPiece("straight-full"),
      createPiece("straight-full"),
      createPiece("straight-full"),
    ],
  });
  return useEditorStore.getState().track;
}

describe("连续多选", () => {
  beforeEach(() => setup());

  it("Shift+点击扩展选区，selectedIndices 返回连续区间", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2, 3]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[3]);
  });

  it("普通点击重置为单选", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[3]!);
    store.select(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([2]);
  });

  it("整体旋转只影响选区内的模块", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);
    store.rotateSelected(15);
    const turns = useEditorStore.getState().track.pieces.map((p) => p.turn ?? 0);
    expect(turns[0]).toBe(0);
    expect(turns[1]).toBe(15);
    expect(turns[2]).toBe(15);
    expect(turns[3]).toBe(0);
  });

  it("整体拖动把选区模块一起平移，选区外不动", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);
    const before = buildLayout(useEditorStore.getState().track).pieces.map((p) => ({ x: p.entry.x, y: p.entry.y }));

    store.beginDrag(uids[1]!, { x: before[1]!.x, y: before[1]!.y });
    expect(useEditorStore.getState().drag?.groupOrigins?.size).toBe(2);
    store.moveDrag({ x: before[1]!.x + 50, y: before[1]!.y + 30 });
    store.endDrag();

    const after = buildLayout(useEditorStore.getState().track).pieces.map((p) => ({ x: p.entry.x, y: p.entry.y }));
    expect(after[1]!.x - before[1]!.x).toBeCloseTo(50, 3);
    expect(after[1]!.y - before[1]!.y).toBeCloseTo(30, 3);
    expect(after[2]!.x - before[2]!.x).toBeCloseTo(50, 3);
    expect(after[2]!.y - before[2]!.y).toBeCloseTo(30, 3);
    // 选区外不动
    expect(after[0]!.x).toBeCloseTo(before[0]!.x, 3);
    expect(after[3]!.x).toBeCloseTo(before[3]!.x, 3);
  });
});
