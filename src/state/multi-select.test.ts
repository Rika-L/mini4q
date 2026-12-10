import { beforeEach, describe, expect, it } from "vitest";
import { createTrack, createPiece } from "@/core/model/factory";
import { buildLayout } from "@/core/geom/layout";
import { trackWithDrag, useEditorStore } from "./editor-store";

function setup() {
  const base = createTrack({ startDefId: "start" });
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

describe("多选与撤销", () => {
  beforeEach(() => setup());

  it("撤销导致模块减少时，选区收缩而不是整段丢失", () => {
    // 用 addPiece 逐个添加，让每次添加都进撤销历史；newTrack 是空画布
    useEditorStore.getState().newTrack();
    for (let i = 0; i < 3; i++) useEditorStore.getState().addPiece("straight-full");
    const uids = useEditorStore.getState().track.pieces.map((p) => p.uid);
    expect(uids).toHaveLength(3);
    useEditorStore.getState().select(uids[0]!);
    useEditorStore.getState().selectRange(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([0, 1, 2]);

    // 撤销最后一次添加（模块 3 消失）
    useEditorStore.getState().undo();
    const indices = useEditorStore.getState().selectedIndices();
    // 选区应收缩为仍存在的下标，而不是变空
    expect(indices.length).toBeGreaterThan(0);
    expect(indices.length).toBeLessThan(3);
    expect(Math.max(...indices)).toBeLessThan(useEditorStore.getState().track.pieces.length);
  });
});

describe("框选", () => {
  beforeEach(() => setup());

  it("框选覆盖的模块形成连续选区", () => {
    const store = useEditorStore.getState();
    // 起点在 (0,0)，后续全长直道依次向右；框选覆盖前 3 个模块
    store.selectBox({ x: -20, y: -30, w: 200, h: 60 });
    const indices = useEditorStore.getState().selectedIndices();
    expect(indices.length).toBeGreaterThanOrEqual(2);
    expect(indices[0]).toBe(0);
  });

  it("框选空白区域清空选区", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    store.selectBox({ x: 5000, y: 5000, w: 10, h: 10 });
    expect(useEditorStore.getState().selection).toBeNull();
    expect(useEditorStore.getState().selectedIndices()).toEqual([]);
  });
});

describe("框选后整体拖动", () => {
  beforeEach(() => setup());

  it("框选的多个模块一起平移", () => {
    const track = useEditorStore.getState().track;
    useEditorStore.getState().selectBox({ x: -20, y: -30, w: 200, h: 60 });
    const indices = useEditorStore.getState().selectedIndices();
    expect(indices.length).toBeGreaterThanOrEqual(2);

    const uid = track.pieces[1]!.uid;
    const before = buildLayout(track).pieces.map((p) => ({ x: p.entry.x, y: p.entry.y }));
    useEditorStore.getState().beginDrag(uid, { x: before[1]!.x, y: before[1]!.y });
    expect(useEditorStore.getState().drag?.groupOrigins?.size).toBe(indices.length);
    useEditorStore.getState().moveDrag({ x: before[1]!.x + 40, y: before[1]!.y + 20 });
    useEditorStore.getState().endDrag();

    const after = buildLayout(useEditorStore.getState().track).pieces.map((p) => ({ x: p.entry.x, y: p.entry.y }));
    expect(after[1]!.x - before[1]!.x).toBeCloseTo(40, 3);
    expect(after[2]!.x - before[2]!.x).toBeCloseTo(40, 3);
  });
});

describe("多选模式开关", () => {
  beforeEach(() => setup());

  it("可切换多选模式，开关状态独立保存", () => {
    expect(useEditorStore.getState().multiSelectMode).toBe(false);
    useEditorStore.getState().toggleMultiSelectMode();
    expect(useEditorStore.getState().multiSelectMode).toBe(true);
    useEditorStore.getState().toggleMultiSelectMode();
    expect(useEditorStore.getState().multiSelectMode).toBe(false);
  });
});

describe("多选批量镜像与反接", () => {
  beforeEach(() => setup());

  it("多选时镜像作用于整个选区", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);
    const before = useEditorStore.getState().track.pieces.map((p) => p.flip);
    useEditorStore.getState().toggleFlipSelected();
    const after = useEditorStore.getState().track.pieces.map((p) => p.flip);
    expect(after[1]).toBe(!before[1]);
    expect(after[2]).toBe(!before[2]);
    expect(after[0]).toBe(before[0]);
    expect(after[3]).toBe(before[3]);
  });

  it("多选时反接作用于整个选区中的坡道", () => {
    // 反接只对坡道（profile/slope）生效，直道保持不变
    const base = useEditorStore.getState().track;
    useEditorStore.getState().setTrack({
      ...base,
      pieces: [base.pieces[0]!, createPiece("bank-30"), createPiece("bank-30")],
    });
    const uids = useEditorStore.getState().track.pieces.map((p) => p.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().selectRange(uids[2]!);
    useEditorStore.getState().toggleReverseSelected();
    const reversed = useEditorStore.getState().track.pieces.map((p) => !!p.reverse);
    expect(reversed[1]).toBe(true);
    expect(reversed[2]).toBe(true);
    expect(reversed[0]).toBe(false);
  });

  it("反接忽略非坡道模块", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    useEditorStore.getState().toggleReverseSelected();
    expect(useEditorStore.getState().track.pieces[1]!.reverse).toBeUndefined();
  });

  it("多选拖动中旋转时整组位姿都落盘，不回退到拖动前", () => {
    const track = setup();
    const uids = track.pieces.map((p) => p.uid);
    const store = useEditorStore.getState();
    store.select(uids[1]!);
    useEditorStore.getState().selectRange(uids[2]!);
    // 按下第一个模块并整组平移
    useEditorStore.getState().beginDrag(uids[1]!, { x: 0, y: 0 });
    useEditorStore.getState().moveDrag({ x: 200, y: 100 });
    const groupPoses = useEditorStore.getState().drag?.groupPoses;
    expect(groupPoses?.size).toBe(2);
    // 拖动中镜像：不改位置，finishDragOfSelected 应把组内两块的拖动位姿都落盘。
    // 修复前只有主拖模块落盘，另一块会回退到拖动前的位置（undefined）。
    useEditorStore.getState().toggleFlipSelected();
    const after = useEditorStore.getState().track;
    for (const uid of [uids[1]!, uids[2]!]) {
      const free = after.pieces.find((p) => p.uid === uid)!.free;
      expect(free).toEqual(groupPoses!.get(uid));
    }
    expect(useEditorStore.getState().drag).toBeNull();
  });
});

function setupAutoTurnGroup() {
  const base = createTrack();
  useEditorStore.getState().setTrack({
    ...base,
    pieces: [
      // 按下时 autoTurn 的择优锚点在该自由模块入口 (300,-100)，会让弯道的解析镜像为 true
      createPiece("straight-full", { free: { x: 300, y: -100, heading: 0 } }),
      createPiece("start", { free: { x: 100, y: 0, heading: 0 } }),
      createPiece("corner-90", { free: { x: 100, y: 0, heading: 0 }, autoTurn: true }),
    ],
  });
  return useEditorStore.getState().track;
}

describe("多选拖动保留各模块解析镜像", () => {
  beforeEach(() => setupAutoTurnGroup());

  it("组内 autoTurn 弯道的解析 flip 在预览和落盘时都不被存储 flip 覆盖", () => {
    const track = useEditorStore.getState().track;
    const corner = track.pieces[2]!;
    const before = buildLayout(track).pieces;
    // 前置条件：弯道存储 flip=false，但按下时 autoTurn 解析出 flip=true
    expect(corner.flip).toBe(false);
    expect(before[2]!.flip).toBe(true);

    const store = useEditorStore.getState();
    store.select(track.pieces[1]!.uid);
    store.selectRange(corner.uid);
    store.beginDrag(corner.uid, { x: before[2]!.entry.x, y: before[2]!.entry.y });
    expect(useEditorStore.getState().drag?.groupFlips?.get(corner.uid)).toBe(true);
    store.moveDrag({ x: before[2]!.entry.x + 50, y: before[2]!.entry.y + 30 });

    const dragging = useEditorStore.getState();
    const preview = buildLayout(trackWithDrag(dragging.track, dragging.drag)).pieces[2]!;
    expect(preview.flip).toBe(true);

    store.endDrag();
    expect(buildLayout(useEditorStore.getState().track).pieces[2]!.flip).toBe(true);
    expect(useEditorStore.getState().track.pieces[2]!.flip).toBe(true);
  });

  it("拖动中批量镜像先把组内解析 flip 落盘再切换", () => {
    const track = useEditorStore.getState().track;
    const corner = track.pieces[2]!;
    const before = buildLayout(track).pieces;
    const store = useEditorStore.getState();
    store.select(track.pieces[1]!.uid);
    store.selectRange(corner.uid);
    store.beginDrag(corner.uid, { x: before[2]!.entry.x, y: before[2]!.entry.y });
    store.moveDrag({ x: before[2]!.entry.x + 50, y: before[2]!.entry.y + 30 });
    const groupPoses = useEditorStore.getState().drag?.groupPoses;

    store.toggleFlipSelected();

    const after = useEditorStore.getState().track;
    // 解析 flip=true 先落盘，再被批量镜像翻成 false；修复后会错误地翻成 true
    expect(after.pieces[2]!.flip).toBe(false);
    expect(after.pieces[2]!.free).toEqual(groupPoses!.get(corner.uid));
  });
});
