import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPiece, createTrack } from "@/core/model/factory";
import { trackSchema } from "@/core/model/schema";
import { buildLayout } from "@/core/geom/layout";
import { freePoseFromLayout, GRID_STEPS, HISTORY_LIMIT, selectedUidsFromIndices, selectionFromIndices, trackWithDrag, useEditorStore } from "./editor-store";

/** 编辑器默认为空画布；多数编辑用例显式放一个起点作为基准 */
function reset() {
  const store = useEditorStore.getState();
  store.setTrack({ ...store.track, pieces: [createPiece("start")] });
  useEditorStore.temporal.getState().clear();
}

describe("selectionFromIndices", () => {
  it("keeps the longest contiguous run as the anchor/head range", () => {
    expect(selectionFromIndices([4, 1, 2, 2, 7])).toEqual({ anchor: 1, head: 2, extra: [4, 7] });
  });

  it("sorts reverse-built ranges and moves gaps to extra indices", () => {
    expect(selectionFromIndices([5, 4, 3, 1])).toEqual({ anchor: 3, head: 5, extra: [1] });
  });

  it("collapses duplicate single indices to a single selection", () => {
    expect(selectionFromIndices([2, 2, 2])).toEqual({ anchor: 2, head: 2 });
  });

  it("ignores non-integer and negative indices from damaged state", () => {
    expect(selectionFromIndices([Number.NaN, 1.5, -2, 3, 3, Number.POSITIVE_INFINITY]))
      .toEqual({ anchor: 3, head: 3 });
    expect(selectionFromIndices([Number.NaN, -1, 2.5])).toEqual({ anchor: 0, head: 0 });
  });
});

describe("editor selection helpers", () => {
  it("selectedUidsFromIndices skips invalid indices and preserves unique uids", () => {
    const track = createTrack({ startDefId: "start" });
    track.pieces.push(createPiece("straight-full"), createPiece("corner-90"));
    const uids = track.pieces.map((piece) => piece.uid);
    expect([...selectedUidsFromIndices(track, [-1, 2, 0, 2, 99])]).toEqual([uids[2], uids[0]]);
  });

  it("freePoseFromLayout removes the piece turn from the layout heading", () => {
    const pose = freePoseFromLayout({
      entry: { x: 12, y: -8, heading: 395, z: 0 },
      piece: { turn: 30 },
    } as never);
    expect(pose).toEqual({ x: 12, y: -8, heading: 5 });
  });
});

describe("编辑动作", () => {
  beforeEach(reset);

  it("setViewport 忽略非有限或负尺寸", () => {
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    const before = useEditorStore.getState().viewport;
    for (const [width, height] of [[Number.NaN, 600], [800, Number.POSITIVE_INFINITY], [-1, 600]]) {
      useEditorStore.getState().setViewport(width, height);
    }
    expect(useEditorStore.getState().viewport).toBe(before);
    useEditorStore.getState().setViewport(1024, 768);
    expect(useEditorStore.getState().viewport).toEqual({ width: 1024, height: 768 });
  });

  it("框选忽略非有限矩形，不误清空选区", () => {
    reset();
    useEditorStore.getState().selectAll();
    const before = useEditorStore.getState().selection;
    useEditorStore.getState().selectBox({ x: Number.NaN, y: 0, w: 10, h: 10 });
    useEditorStore.getState().selectBox({ x: 0, y: 0, w: Number.POSITIVE_INFINITY, h: 10 });
    expect(useEditorStore.getState().selection).toBe(before);
  });

  it("框选归一化极大有限负宽高时不会溢出并误选整条赛道", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full", { free: { x: 2000, y: 1500, heading: 0 } })],
    };
    useEditorStore.getState().setTrack(track);
    useEditorStore.setState({ selection: null, selectedUid: null });
    useEditorStore.getState().selectBox({
      x: Number.MAX_VALUE,
      y: Number.MAX_VALUE,
      w: -Number.MAX_VALUE,
      h: -Number.MAX_VALUE,
    });
    expect(useEditorStore.getState().selection).toBeNull();
    expect(useEditorStore.getState().selectedUid).toBeNull();
  });

  it("框选收到缺失的矩形容器时不抛异常，不误清空选区", () => {
    reset();
    useEditorStore.getState().selectAll();
    const before = useEditorStore.getState().selection;
    for (const bad of [null, undefined, 42, "rect"] as unknown as Array<{ x: number; y: number; w: number; h: number }>) {
      expect(() => useEditorStore.getState().selectBox(bad)).not.toThrow();
      expect(useEditorStore.getState().selection).toBe(before);
    }
  });

  it("setCamera 忽略非有限相机", () => {
    const before = useEditorStore.getState().camera;
    for (const camera of [
      { scale: Number.NaN, x: 0, y: 0 },
      { scale: 0, x: 0, y: 0 },
      { scale: -2, x: 0, y: 0 },
      { scale: 1, x: Number.POSITIVE_INFINITY, y: 0 },
      { scale: 1, x: 0, y: Number.NEGATIVE_INFINITY },
    ]) {
      useEditorStore.getState().setCamera(camera);
    }
    expect(useEditorStore.getState().camera).toBe(before);
    const valid = { scale: 2, x: 10, y: -20 };
    useEditorStore.getState().setCamera(valid);
    expect(useEditorStore.getState().camera).toBe(valid);
  });

  it("setCamera 忽略缺失的相机容器，不抛异常", () => {
    const before = useEditorStore.getState().camera;
    for (const bad of [null, undefined, 42, "camera"]) {
      expect(() => useEditorStore.getState().setCamera(bad as never)).not.toThrow();
    }
    expect(useEditorStore.getState().camera).toBe(before);
  });

  it("幽灵选中项下粘贴仍追加到末尾", () => {
    const track = createTrack({ startDefId: "start" });
    const copied = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...track, pieces: [...track.pieces, copied] });
    useEditorStore.getState().select(copied.uid);
    useEditorStore.getState().copySelection();
    const ghostUid = "deleted-piece-uid";
    useEditorStore.setState({ selectedUid: ghostUid, selection: null });

    useEditorStore.getState().pasteClipboard();

    const state = useEditorStore.getState();
    expect(state.track.pieces).toHaveLength(3);
    expect(state.track.pieces[2]!.uid).toBe(state.selectedUid);
    expect(state.track.pieces[2]!.defId).toBe("straight-full");
  });

  it("zoomBy 忽略非有限或负倍率", () => {
    useEditorStore.setState({ viewport: { width: 800, height: 600 }, camera: { scale: 1, x: 0, y: 0 } });
    const before = useEditorStore.getState().camera;
    for (const factor of [Number.NaN, Number.POSITIVE_INFINITY, 0, -2]) useEditorStore.getState().zoomBy(factor);
    expect(useEditorStore.getState().camera).toBe(before);
    useEditorStore.getState().zoomBy(2);
    expect(useEditorStore.getState().camera.scale).toBe(2);
  });

  it("切换赛道或清空后重置粘贴计数，避免沿用旧偏移", () => {
    const store = useEditorStore.getState();
    useEditorStore.setState({ clipboardPastes: 5 });
    store.newTrack();
    expect(useEditorStore.getState().clipboardPastes).toBe(0);
    useEditorStore.setState({ clipboardPastes: 5 });
    store.setTrack(createTrack());
    expect(useEditorStore.getState().clipboardPastes).toBe(0);
    useEditorStore.setState({ clipboardPastes: 5 });
    store.clear();
    expect(useEditorStore.getState().clipboardPastes).toBe(0);
  });

  it("网格步长按共享序列循环，正反向到两端后回绕", () => {
    const store = useEditorStore.getState();
    store.setGridStep(10);
    store.cycleGridStep(1);
    expect(useEditorStore.getState().gridStep).toBe(20);
    store.cycleGridStep(-1);
    expect(useEditorStore.getState().gridStep).toBe(10);
    useEditorStore.setState({ gridStep: GRID_STEPS[0] });
    store.cycleGridStep(-1);
    expect(useEditorStore.getState().gridStep).toBe(GRID_STEPS[GRID_STEPS.length - 1]);
    store.cycleGridStep(1);
    expect(useEditorStore.getState().gridStep).toBe(GRID_STEPS[0]);
  });

  it("网格步长循环防御非法方向", () => {
    const store = useEditorStore.getState();
    store.setGridStep(10);
    const before = useEditorStore.getState();
    for (const dir of [Number.NaN, Number.POSITIVE_INFINITY, 0, 2.7, -100]) {
      store.cycleGridStep(dir as 1 | -1);
      expect(Number.isFinite(useEditorStore.getState().gridStep)).toBe(true);
    }
    expect(useEditorStore.getState().gridStep).toBe(before.gridStep);
  });

  it("addPieceAt 忽略非有限落点，不写入 NaN 位姿", () => {
    const store = useEditorStore.getState();
    store.setTrack(createTrack({ startDefId: "start" }));
    const before = useEditorStore.getState().track;
    for (const point of [
      { x: Number.NaN, y: 0 },
      { x: 0, y: Number.POSITIVE_INFINITY },
      { x: Number.NEGATIVE_INFINITY, y: Number.NEGATIVE_INFINITY },
    ]) {
      store.addPieceAt("straight-full", point);
    }
    expect(useEditorStore.getState().track).toBe(before);
  });

  it("addPieceAt 忽略非有限朝向，不写入 NaN 或 Infinity 位姿", () => {
    const store = useEditorStore.getState();
    store.setTrack(createTrack({ startDefId: "start" }));
    const point = { x: 120, y: 0 };
    for (const heading of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "45", null] as unknown as number[]) {
      store.addPieceAt("straight-full", point, { heading });
    }
    expect(useEditorStore.getState().track.pieces).toHaveLength(1);
    store.addPieceAt("straight-full", point, { heading: 45 });
    const added = useEditorStore.getState().track.pieces[1]!;
    expect(added.free).toEqual({ x: 120, y: 0, heading: 45 });
  });

  it("重复设置同一配色和视图不触发状态变化", () => {
    const before = useEditorStore.getState();
    before.setColorMode(before.colorMode);
    before.setViewMode(before.viewMode);
    expect(useEditorStore.getState()).toBe(before);
  });

  it("非法视图模式被忽略", () => {
    const before = useEditorStore.getState();
    before.setViewMode("invalid" as never);
    expect(useEditorStore.getState()).toBe(before);
  });

  it("非法配色模式被忽略", () => {
    const before = useEditorStore.getState();
    for (const mode of ["invalid", "constructor", null, undefined, 1] as unknown as Array<never>) {
      before.setColorMode(mode);
      expect(useEditorStore.getState().colorMode).toBe(before.colorMode);
    }
  });

  it("重复设置同一相机引用不触发状态变化", () => {
    const before = useEditorStore.getState();
    before.setCamera(before.camera);
    expect(useEditorStore.getState()).toBe(before);
  });

  it("反接支持拱形和断崖，跳过平直模块", () => {
    useEditorStore.getState().setTrack({
      ...useEditorStore.getState().track,
      pieces: [
        createPiece("start"),
        createPiece("bank-straight-20"),
        createPiece("cliff-30"),
        createPiece("straight-full"),
      ],
    });
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().selectRange(uids[2]!);
    useEditorStore.getState().toggleReverseSelected();
    const reversed = useEditorStore.getState().track.pieces.map((piece) => !!piece.reverse);
    expect(reversed).toEqual([false, true, true, false]);
  });

  it("把转角设成当前值不产生新赛道", () => {
    const track = { ...createTrack(), pieces: [createPiece("start", { turn: 90 })] };
    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(track.pieces[0]!.uid);
    const before = useEditorStore.getState().track;
    useEditorStore.getState().setSelectedTurn(90);
    expect(useEditorStore.getState().track).toBe(before);
    useEditorStore.getState().setSelectedTurn(45);
    expect(useEditorStore.getState().track.pieces[0]!.turn).toBe(45);
  });

  it("非有限转角被忽略，不把选中模块偷偷归零", () => {
    const track = { ...createTrack(), pieces: [createPiece("start", { turn: 90 })] };
    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(track.pieces[0]!.uid);
    useEditorStore.getState().setSelectedTurn(Number.NaN);
    expect(useEditorStore.getState().track.pieces[0]!.turn).toBe(90);
  });

  it("非有限轻推被忽略，不污染模块坐标", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(track.pieces[0]!.uid);
    const before = useEditorStore.getState().track;
    useEditorStore.getState().nudgeSelection(Number.NaN, 10);
    expect(useEditorStore.getState().track).toBe(before);
  });

  it("重复选中同一模块不产生新状态", () => {
    const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] };
    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(track.pieces[1]!.uid);
    const selected = useEditorStore.getState();
    useEditorStore.getState().select(track.pieces[1]!.uid);
    expect(useEditorStore.getState()).toBe(selected);
    useEditorStore.getState().select(null);
    const cleared = useEditorStore.getState();
    useEditorStore.getState().select(null);
    expect(useEditorStore.getState()).toBe(cleared);
  });

  it("聚焦选区把相机缩放并居中到选中模块", () => {
    const far = createPiece("straight-full", { free: { x: 2000, y: 1500, heading: 0 } });
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [createPiece("start"), far] });
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    useEditorStore.getState().select(far.uid);
    useEditorStore.getState().focusSelection();
    const camera = useEditorStore.getState().camera;
    expect(camera.x).toBeGreaterThan(1500);
    expect(camera.y).toBeGreaterThan(1000);
    expect(camera.scale).toBeGreaterThan(0.05);
  });

  it("按编号聚焦模块时极大有限坐标不会溢出相机中心", () => {
    const huge = Number.MAX_VALUE;
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start"),
        createPiece("straight-full", { free: { x: huge, y: huge, heading: 0 } }),
      ],
    };
    useEditorStore.getState().setTrack(track);
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    useEditorStore.getState().focusPiece(1);
    const camera = useEditorStore.getState().camera;
    expect(Number.isFinite(camera.x)).toBe(true);
    expect(Number.isFinite(camera.y)).toBe(true);
  });

  it("规整布局时极大有限坐标不会溢出成无限位姿", () => {
    const huge = Number.MAX_VALUE;
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start"),
        createPiece("straight-full", { free: { x: huge, y: huge, heading: 0 } }),
      ],
    };
    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().rebuildLayout();
    const free = useEditorStore.getState().track.pieces[1]!.free!;
    expect(Number.isFinite(free.x)).toBe(true);
    expect(Number.isFinite(free.y)).toBe(true);
  });

  it("按编号跳转忽略非整数或非法的模块下标", () => {
    const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] };
    useEditorStore.getState().setTrack(track);
    useEditorStore.setState({ viewport: { width: 800, height: 600 }, selectedUid: null, selection: null });
    for (const index of [Number.NaN, Number.POSITIVE_INFINITY, 1.5, "1", null, undefined, {}] as unknown as number[]) {
      useEditorStore.getState().focusPieceByIndex(index);
      expect(useEditorStore.getState().selectedUid).toBeNull();
    }
    useEditorStore.getState().focusPieceByIndex(1);
    expect(useEditorStore.getState().selectedUid).toBe(track.pieces[1]!.uid);
  });

  it("添加模块后自动选中它，再次添加时接在它后面", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    const first = useEditorStore.getState().selectedUid;
    expect(useEditorStore.getState().track.pieces).toHaveLength(2);
    useEditorStore.getState().addPiece("corner-90");
    const state = useEditorStore.getState();
    expect(state.track.pieces.map((p) => p.defId)).toEqual(["start", "straight-full", "corner-90"]);
    expect(state.selectedUid).toBe(state.track.pieces[2].uid);
    expect(state.track.pieces[1].uid).toBe(first);
  });

  it("新加入的弯道默认自动转向，可以改成固定方向", () => {
    useEditorStore.getState().addPiece("corner-90");
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ autoTurn: true, flip: false });
    useEditorStore.getState().setTurnMode("right");
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ autoTurn: false, flip: true });
    useEditorStore.getState().setTurnMode("left");
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ autoTurn: false, flip: false });
  });

  it("非法的弯道转向模式被忽略，不改写选中模块", () => {
    useEditorStore.getState().addPiece("corner-90");
    useEditorStore.getState().setTurnMode("right");
    const before = useEditorStore.getState().track;
    for (const mode of ["invalid", "RIGHT", null, undefined, 0, 1]) {
      useEditorStore.getState().setTurnMode(mode as never);
    }
    expect(useEditorStore.getState().track).toBe(before);
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ autoTurn: false, flip: true });
  });

  it("没有选中项时追加到末尾", () => {
    useEditorStore.getState().select(null);
    useEditorStore.getState().addPiece("wave");
    expect(useEditorStore.getState().track.pieces[1]?.defId).toBe("wave");
  });

  it("选中幽灵模块后添加仍能落件，不留失效锚点", () => {
    const store = useEditorStore.getState();
    store.select("ghost-uid");
    expect(useEditorStore.getState().selectedUid).toBeNull();
    useEditorStore.getState().addPiece("straight-full");
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.defId)).toEqual(["start", "straight-full"]);
  });

  it("选中项指向已不存在的模块时追加到末尾而不是丢弃", () => {
    useEditorStore.setState({ selectedUid: "ghost-uid", selection: null });
    useEditorStore.getState().addPiece("straight-full");
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.defId)).toEqual(["start", "straight-full"]);
  });

  it("旋转与镜像只作用于选中的模块", () => {
    useEditorStore.getState().addPiece("straight-full");
    useEditorStore.getState().rotateSelected(15);
    useEditorStore.getState().toggleFlipSelected();
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ turn: 15, flip: true });
    expect(useEditorStore.getState().track.pieces[0]).toMatchObject({ turn: 0, flip: false });
  });

  it("整条赛道旋转改变起点朝向并可以撤销", () => {
    useEditorStore.getState().addPiece("straight-full");
    const before = buildLayout(useEditorStore.getState().track).pieces[1]!.entry;

    useEditorStore.getState().rotateTrack(90);
    const after = buildLayout(useEditorStore.getState().track).pieces[1]!.entry;
    expect(after.x).toBeCloseTo(-before.y, 6);
    expect(after.y).toBeCloseTo(before.x, 6);
    expect(after.heading - before.heading).toBeCloseTo(90, 6);

    useEditorStore.temporal.getState().undo();
    const restored = buildLayout(useEditorStore.getState().track).pieces[1]!.entry;
    expect(restored.x).toBeCloseTo(before.x, 6);
    expect(restored.y).toBeCloseTo(before.y, 6);
    expect(restored.heading).toBeCloseTo(before.heading, 6);
  });

  it("刷新布局数值未变时保留引用，避免误报未保存", () => {
    const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] };
    useEditorStore.getState().loadTrack(track);
    const before = useEditorStore.getState().track;
    useEditorStore.getState().rebuildLayout();
    const after = useEditorStore.getState().track;
    expect(after).toBe(before);
    expect(after).toBe(useEditorStore.getState().savedSnapshot);
  });

  it("已保存赛道一键对齐无修复后仍显示已保存", () => {
    const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] };
    useEditorStore.getState().loadTrack(track);
    const count = useEditorStore.getState().autoAlign();
    expect(count).toBe(0);
    const state = useEditorStore.getState();
    expect(state.track).toBe(state.savedSnapshot);
  });

  it("刷新布局会规整浮点误差并强制重建布局，但不占用撤销历史", () => {
    const original = { x: 64.0004, y: 3.0004, heading: 10.0004 };
    useEditorStore.getState().setTrack({
      ...useEditorStore.getState().track,
      pieces: [createPiece("start"), createPiece("straight-full", { free: original })],
    });
    useEditorStore.temporal.getState().clear();
    const before = useEditorStore.getState().track;

    useEditorStore.getState().rebuildLayout();

    const after = useEditorStore.getState().track;
    expect(after).not.toBe(before);
    expect(after.pieces[1]!.free).toEqual({ x: 64, y: 3, heading: 10 });
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("刷新布局会把损坏的自由坐标归零，不把 NaN 留在赛道里", () => {
    useEditorStore.getState().setTrack({
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full", { free: { x: Number.NaN, y: Number.POSITIVE_INFINITY, heading: 10 } })],
    });
    useEditorStore.temporal.getState().clear();
    useEditorStore.getState().rebuildLayout();
    expect(useEditorStore.getState().track.pieces[1]!.free).toEqual({ x: 0, y: 0, heading: 10 });
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("自动对齐修复错位模块，并通过撤销还原", () => {
    useEditorStore.getState().setTrack({
      ...useEditorStore.getState().track,
      pieces: [createPiece("start"), createPiece("straight-full", { free: { x: 64, y: 3, heading: 10 } })],
    });
    useEditorStore.temporal.getState().clear();

    expect(useEditorStore.getState().autoAlign()).toBe(1);
    const entry = buildLayout(useEditorStore.getState().track).pieces[1]!.entry;
    expect(entry.x).toBeCloseTo(60, 6);
    expect(entry.y).toBeCloseTo(0, 6);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track.pieces[1]!.free).toEqual({ x: 64, y: 3, heading: 10 });
  });

  it("没有选中项时旋转、镜像、删除都不改变赛道", () => {
    const before = useEditorStore.getState().track;
    const store = useEditorStore.getState();
    store.select(null);
    store.rotateSelected(15);
    store.toggleFlipSelected();
    store.removeSelected();
    expect(useEditorStore.getState().track).toBe(before);
  });

  it("选区残留越界索引时编辑动作安全忽略越界项", () => {
    const start = createPiece("start");
    const straight = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [start, straight] });
    useEditorStore.setState({ selection: { anchor: 0, head: 5, extra: [-3, 99] }, selectedUid: straight.uid });
    const before = useEditorStore.getState().track;
    useEditorStore.getState().duplicateSelected();
    expect(() => useEditorStore.getState().rotateSelection(15)).not.toThrow();
    expect(() => useEditorStore.getState().nudgeSelection(10, 0)).not.toThrow();
    const track = useEditorStore.getState().track;
    expect(track.pieces.length).toBeGreaterThanOrEqual(2);
    for (const piece of track.pieces) expect(piece).toBeTruthy();
    expect(before.pieces[0]).toBe(start);
  });

  it("起点可以删除，删完后是空画布", () => {
    const store = useEditorStore.getState();
    store.select(store.track.pieces[0].uid);
    store.removeSelected();
    expect(useEditorStore.getState().track.pieces).toHaveLength(0);
  });

  it("多选删除包含首件时全部删除", () => {
    useEditorStore.getState().addPiece("straight-full");
    useEditorStore.getState().addPiece("corner-90");
    const uids = useEditorStore.getState().track.pieces.map((p) => p.uid);
    useEditorStore.getState().select(uids[0]!);
    useEditorStore.getState().selectRange(uids[2]!);
    useEditorStore.getState().removeSelected();
    expect(useEditorStore.getState().track.pieces).toHaveLength(0);
  });

  it("多选后添加模块时选区同步到新模块的新下标", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    useEditorStore.getState().selectRange(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2]);

    store.addPiece("wave");

    const state = useEditorStore.getState();
    expect(state.track.pieces[3]!.defId).toBe("wave");
    expect(state.selectedUid).toBe(state.track.pieces[3]!.uid);
    expect(state.selection).toEqual({ anchor: 3, head: 3 });
    expect(state.selectedIndices()).toEqual([3]);
  });

  it("插到多选区间前面时选区按新下标指向新模块", () => {
    const base = useEditorStore.getState().track;
    useEditorStore.getState().setTrack({
      ...base,
      pieces: [
        createPiece("start"),
        createPiece("straight-full", { free: { x: 1000, y: 1000, heading: 0 } }),
        createPiece("straight-full"),
      ],
    });
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    // 保持连续区间 [1,2]，但让 head 指向前方端口未连接的模块，触发插到前面
    useEditorStore.getState().select(uids[2]!);
    useEditorStore.getState().selectRange(uids[1]!);

    useEditorStore.getState().addPiece("wave");

    const state = useEditorStore.getState();
    expect(state.track.pieces[1]!.defId).toBe("wave");
    expect(state.selectedUid).toBe(state.track.pieces[1]!.uid);
    expect(state.selection).toEqual({ anchor: 1, head: 1 });
    expect(state.selectedIndices()).toEqual([1]);
  });

  it("清空后是空画布", () => {
    useEditorStore.getState().addPiece("wave");
    useEditorStore.getState().clear();
    const state = useEditorStore.getState();
    expect(state.track.pieces).toHaveLength(0);
    expect(state.selectedUid).toBeNull();
  });
});

describe("拖动单个模块", () => {
  beforeEach(reset);

  it("按下的指针坐标非有限时不启动拖拽，不污染落盘位姿", () => {
    useEditorStore.getState().addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const uid = track.pieces[1]!.uid;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      useEditorStore.getState().beginDrag(uid, { x: bad, y: 100 });
      expect(useEditorStore.getState().drag).toBeNull();
      useEditorStore.getState().moveDrag({ x: 200, y: 80 });
      useEditorStore.getState().endDrag();
      const free = useEditorStore.getState().track.pieces[1]!.free;
      expect(free === undefined || (Number.isFinite(free.x) && Number.isFinite(free.y))).toBe(true);
    }
  });

  it("拖拽移动收到缺失坐标容器时不抛异常，保留当前拖拽", () => {
    useEditorStore.getState().addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const origin = buildLayout(track).pieces[1]!.entry;
    useEditorStore.getState().beginDrag(track.pieces[1]!.uid, origin);
    const dragging = useEditorStore.getState().drag;
    expect(dragging).not.toBeNull();
    for (const bad of [null, undefined, 42, "pointer"] as unknown as Array<{ x: number; y: number }>) {
      expect(() => useEditorStore.getState().moveDrag(bad)).not.toThrow();
      expect(useEditorStore.getState().drag).toBe(dragging);
    }
    useEditorStore.getState().endDrag();
  });

  it("拖动中间模块时，后面的模块留在原位", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const uid = track.pieces[1]!.uid;
    const followingUid = track.pieces[2]!.uid;
    const before = buildLayout(track).pieces[2]!.entry;
    const origin = buildLayout(track).pieces[1]!.entry;

    store.beginDrag(uid, origin);
    expect(useEditorStore.getState().drag?.following?.uid).toBe(followingUid);
    useEditorStore.getState().moveDrag({ x: origin.x + 400, y: origin.y + 300 });

    const dragging = useEditorStore.getState();
    const display = buildLayout(trackWithDrag(dragging.track, dragging.drag));
    expect(display.pieces[1]!.entry.x).toBeCloseTo(origin.x + 400, 0);
    expect(display.pieces[2]!.entry.x).toBeCloseTo(before.x, 6);
    expect(display.pieces[2]!.entry.y).toBeCloseTo(before.y, 6);
  });

  it("松手后只有被拖模块和紧随其后的模块记录自由位姿", () => {
    useEditorStore.getState().addPiece("straight-full");
    useEditorStore.getState().addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const origin = buildLayout(track).pieces[1]!.entry;
    const before = buildLayout(track).pieces[2]!.entry;

    useEditorStore.getState().beginDrag(track.pieces[1]!.uid, origin);
    useEditorStore.getState().moveDrag({ x: origin.x + 400, y: origin.y + 300 });
    useEditorStore.getState().endDrag();

    const state = useEditorStore.getState();
    expect(state.drag).toBeNull();
    expect(state.track.pieces[1]!.free).toBeDefined();
    expect(state.track.pieces[2]!.free).toBeDefined();
    expect(buildLayout(state.track).pieces[2]!.entry.x).toBeCloseTo(before.x, 6);
    expect(buildLayout(state.track).pieces[2]!.entry.y).toBeCloseTo(before.y, 6);
  });

  it("一次拖动作为一步撤销，后续模块一起恢复", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const origin = buildLayout(track).pieces[1]!.entry;

    store.beginDrag(track.pieces[1]!.uid, origin);
    useEditorStore.getState().moveDrag({ x: origin.x + 400, y: origin.y + 300 });
    useEditorStore.getState().endDrag();
    useEditorStore.getState().undo();

    expect(useEditorStore.getState().track).toBe(track);
  });

  it("拖动末尾模块时不需要固定其他模块", () => {
    useEditorStore.getState().addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const origin = buildLayout(track).pieces[1]!.entry;
    useEditorStore.getState().beginDrag(track.pieces[1]!.uid, origin);
    expect(useEditorStore.getState().drag?.following).toBeUndefined();
  });

  it("空白处拖动按当前网格步长吸附", () => {
    reset();
    const store = useEditorStore.getState();
    store.setGridStep(50);
    const uid = useEditorStore.getState().track.pieces[0]!.uid;
    const origin = buildLayout(useEditorStore.getState().track).pieces[0]!.entry;
    // 拖到远离所有端口的位置，只触发网格吸附（不吸附到任何端口）
    store.beginDrag(uid, origin);
    useEditorStore.getState().moveDrag({ x: origin.x + 233, y: origin.y + 127 });
    const pose = useEditorStore.getState().drag!.pose;
    expect(pose.x % 50).toBeCloseTo(0, 6);
    expect(pose.y % 50).toBeCloseTo(0, 6);
    useEditorStore.setState({ gridStep: 10 });
  });

  it("单块拖拽预览也固定选区下游模块，与松手结果一致", () => {
    const base = createTrack({ startDefId: "start" });
    const track: typeof base = {
      ...base,
      pieces: [
        base.pieces[0]!,
        createPiece("straight-full"),
        createPiece("straight-full"),
        createPiece("straight-full"),
      ],
    };
    useEditorStore.getState().setTrack(track);
    const uid = track.pieces[1]!.uid;
    const followerUid = track.pieces[3]!.uid;
    const origin = buildLayout(track).pieces[1]!.entry;
    useEditorStore.getState().select(uid);
    useEditorStore.getState().selectRange(track.pieces[2]!.uid);
    useEditorStore.getState().beginDrag(uid, origin);

    const dragging = useEditorStore.getState();
    expect(dragging.drag?.followers?.map((item) => item.uid)).toEqual([followerUid]);
    expect(dragging.drag?.groupPoses).toBeUndefined();
    useEditorStore.getState().moveDrag({ x: origin.x + 40, y: origin.y + 25 });

    const moved = useEditorStore.getState();
    const pinnedPose = moved.drag!.followers![0]!.pose;
    const preview = trackWithDrag(moved.track, moved.drag);
    expect(preview.pieces.find((piece) => piece.uid === followerUid)!.free).toEqual(pinnedPose);

    useEditorStore.getState().endDrag();
    const committed = useEditorStore.getState().track;
    expect(committed.pieces.find((piece) => piece.uid === followerUid)!.free).toEqual(pinnedPose);
  });

  it("多选后拖动选区外模块会把选区收缩到被拖模块", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    const track = useEditorStore.getState().track;
    const uids = track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    useEditorStore.getState().selectRange(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2]);

    const origin = buildLayout(track).pieces[3]!.entry;
    store.beginDrag(uids[3]!, { x: origin.x, y: origin.y });
    useEditorStore.getState().moveDrag({ x: origin.x + 30, y: origin.y + 20 });
    useEditorStore.getState().endDrag();

    const state = useEditorStore.getState();
    expect(state.selectedUid).toBe(uids[3]);
    expect(state.selection).toEqual({ anchor: 3, head: 3 });
    expect(state.selectedIndices()).toEqual([3]);
  });

  it("自动转向的弯道吸附后形状不翻转，出口与拖动预览一致", () => {
    const base = createTrack({ startDefId: "start" });
    const track = {
      ...base,
      pieces: [
        base.pieces[0]!,
        createPiece("corner-90", { free: { x: 1000, y: 1000, heading: 0 }, autoTurn: true }),
      ],
    };
    useEditorStore.getState().setTrack(track);
    const uid = track.pieces[1]!.uid;
    const before = buildLayout(track).pieces[1]!;
    // 起点出口是 (60, 0)；把弯道入口拖到它附近触发吸附
    useEditorStore.getState().beginDrag(uid, { x: 1000, y: 1000 });
    useEditorStore.getState().moveDrag({ x: 64, y: 2 });
    const dragging = useEditorStore.getState();
    expect(dragging.drag?.target).toMatchObject({ index: 0, end: "entry" });
    const preview = buildLayout(trackWithDrag(dragging.track, dragging.drag)).pieces[1]!;

    useEditorStore.getState().endDrag();
    const after = buildLayout(useEditorStore.getState().track).pieces[1]!;
    expect(after.entry.x).toBeCloseTo(60, 6);
    expect(after.entry.y).toBeCloseTo(0, 6);
    expect(after.exit.x).toBeCloseTo(preview.exit.x, 6);
    expect(after.exit.y).toBeCloseTo(preview.exit.y, 6);
    expect(after.exit.heading).toBeCloseTo(preview.exit.heading, 6);
    // 手工摆放后固定方向，避免之后自动转向又翻过去
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ autoTurn: false, flip: before.flip });
  });
});

describe("视图设置", () => {
  it("默认按路面高度着色，可以切换回家族色", () => {
    expect(useEditorStore.getState().colorMode).toBe("height");
    useEditorStore.getState().setColorMode("family");
    expect(useEditorStore.getState().colorMode).toBe("family");
    useEditorStore.setState({ colorMode: "height" });
  });

  it("显示难点开关可以切换，且不进入撤销历史", () => {
    const before = useEditorStore.getState().track;
    useEditorStore.getState().toggleLabels();
    expect(useEditorStore.getState().showLabels).toBe(false);
    useEditorStore.getState().toggleLabels();
    expect(useEditorStore.getState().showLabels).toBe(true);
    expect(useEditorStore.getState().track).toBe(before);
  });
});

describe("S1102方向键选区回归", () => {
  it("多选后方向键移动主选项时保留连续选区", () => {
    const store = useEditorStore.getState();
    store.setTrack({ ...store.track, pieces: [createPiece("start"), createPiece("straight-full"), createPiece("straight-full"), createPiece("straight-full")] });
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2]);

    useEditorStore.getState().selectRelative(1);

    const state = useEditorStore.getState();
    expect(state.selectedUid).toBe(uids[3]);
    expect(state.selectedIndices()).toEqual([1, 2, 3]);
    expect(state.selection).toEqual({ anchor: 1, head: 3 });
  });
});
describe("撤销与重做", () => {
  beforeEach(reset);

  it("编辑可以撤销和重做", () => {
    const before = useEditorStore.getState().track;
    useEditorStore.getState().addPiece("wave");
    const after = useEditorStore.getState().track;
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track).toBe(before);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().track).toBe(after);
  });

  it("新的编辑会清空重做记录", () => {
    useEditorStore.getState().addPiece("wave");
    useEditorStore.getState().undo();
    useEditorStore.getState().addPiece("straight-full");
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().track.pieces[1]?.defId).toBe("straight-full");
  });

  it("撤销后把越界选区端点钳制到有效范围，保留主选中模块", () => {
    useEditorStore.getState().addPiece("straight-full");
    const uid = useEditorStore.getState().track.pieces[0]!.uid;
    useEditorStore.setState({
      selectedUid: "ghost-uid",
      selection: { anchor: -3, head: -2, extra: [-1] },
    });

    useEditorStore.getState().undo();

    const state = useEditorStore.getState();
    expect(state.selection).toEqual({ anchor: 0, head: 0, extra: [] });
    expect(state.selectedUid).toBe(uid);
  });

  it("选中、相机、网格的变化不进入历史", () => {
    const store = useEditorStore.getState();
    store.addPiece("wave");
    store.select(null);
    store.setCamera({ scale: 2, x: 0, y: 0 });
    store.toggleGrid();
    store.select(useEditorStore.getState().track.pieces[0].uid);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track.pieces).toHaveLength(1);
    expect(useEditorStore.getState().camera.scale).toBe(2);
  });

  it("撤销后选中项指向不存在的模块时取消选中", () => {
    useEditorStore.getState().addPiece("wave");
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().selectedUid).toBeNull();
  });

  it("历史最多保留设定的步数", () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) useEditorStore.getState().addPiece("straight-full");
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(HISTORY_LIMIT);
  });

  it("连续同向轻推合并为一步撤销", () => {
    const store = useEditorStore.getState();
    store.setTrack({
      ...store.track,
      pieces: [createPiece("start"), createPiece("straight-full", { free: { x: 10, y: 0, heading: 0 } })],
    });
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    const start = useEditorStore.getState().track.pieces[1]!.free!.x;
    useEditorStore.temporal.getState().clear();

    for (let i = 0; i < 10; i++) useEditorStore.getState().nudgeSelection(1, 0);

    expect(useEditorStore.getState().track.pieces[1]!.free!.x).toBeCloseTo(start + 10, 6);
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(1);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track.pieces[1]!.free!.x).toBeCloseTo(start, 6);
  });

  it("切换轻推方向会另起一步撤销", () => {
    const store = useEditorStore.getState();
    store.setTrack({
      ...store.track,
      pieces: [createPiece("start"), createPiece("straight-full", { free: { x: 10, y: 0, heading: 0 } })],
    });
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    useEditorStore.temporal.getState().clear();

    useEditorStore.getState().nudgeSelection(1, 0);
    useEditorStore.getState().nudgeSelection(0, 1);

    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(2);
  });

  it("连续同向旋转合并为一步撤销", () => {
    const store = useEditorStore.getState();
    store.setTrack({
      ...store.track,
      pieces: [createPiece("start"), createPiece("straight-full")],
    });
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    useEditorStore.temporal.getState().clear();

    for (let i = 0; i < 10; i++) useEditorStore.getState().rotateSelected(-15);

    expect(useEditorStore.getState().track.pieces[1]!.turn).toBeCloseTo(-150, 6);
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(1);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track.pieces[1]!.turn).toBe(0);
  });

  it("切换旋转方向会另起一步撤销", () => {
    const store = useEditorStore.getState();
    store.setTrack({
      ...store.track,
      pieces: [createPiece("start"), createPiece("straight-full")],
    });
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    useEditorStore.temporal.getState().clear();

    useEditorStore.getState().rotateSelected(-15);
    useEditorStore.getState().rotateSelected(15);

    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(2);
  });
});

describe("赛道名称与保存状态", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("已保存后普通重命名会标记为未保存", () => {
    const store = useEditorStore.getState();
    store.rename("原名");
    store.markSaved();
    expect(useEditorStore.getState().savedSnapshot?.name).toBe("原名");
    const savedAt = useEditorStore.getState().savedSnapshot!.updatedAt;
    // 让 rename 时的时钟确定性地前进 1 秒，避免同毫秒内时间戳相同
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(savedAt) + 1000);
    useEditorStore.getState().rename("新名");
    vi.useRealTimers();
    expect(useEditorStore.getState().track.name).toBe("新名");
    expect(useEditorStore.getState().savedSnapshot?.name).toBe("原名");
    expect(useEditorStore.getState().track).not.toBe(useEditorStore.getState().savedSnapshot);
    // 改名推进 updatedAt：草稿恢复靠它区分已保存与改名未保存，不更新会让草稿被误丢弃
    expect(useEditorStore.getState().track.updatedAt).not.toBe(savedAt);
  });

  it("重命名超长名称被截断到 schema 上限，避免保存时校验失败", () => {
    useEditorStore.getState().rename("长".repeat(50));
    expect(useEditorStore.getState().track.name).toHaveLength(40);
    expect(() => trackSchema.parse(useEditorStore.getState().track)).not.toThrow();
  });

  it("数据库重命名后同步快照名称，保持已保存状态", () => {
    const store = useEditorStore.getState();
    store.rename("原名");
    store.markSaved();
    useEditorStore.getState().renameSaved("新名");
    const state = useEditorStore.getState();
    expect(state.track.name).toBe("新名");
    expect(state.savedSnapshot?.name).toBe("新名");
    // dirty 判定用引用比较：重命名不能让 track 与快照变成两个对象，否则会误报「未保存」
    expect(state.track).toBe(state.savedSnapshot);
  });

  it("数据库重命名时保留未保存的编辑内容", () => {
    const store = useEditorStore.getState();
    store.rename("原名");
    store.markSaved();
    store.addPiece("wave"); // 产生未保存编辑
    useEditorStore.getState().renameSaved("新名");
    const state = useEditorStore.getState();
    expect(state.track.name).toBe("新名");
    expect(state.savedSnapshot?.name).toBe("新名");
    // 未保存的编辑仍在：当前比快照多一个模块
    expect(state.track.pieces.length).toBe(state.savedSnapshot!.pieces.length + 1);
    expect(state.track).not.toBe(state.savedSnapshot);
  });

  it("从未保存的赛道执行数据库重命名不会凭空生成快照", () => {
    useEditorStore.getState().renameSaved("新名");
    expect(useEditorStore.getState().track.name).toBe("新名");
    expect(useEditorStore.getState().savedSnapshot).toBeNull();
  });
});

describe("外部载入赛道的保存状态", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("setTrack 清掉旧快照，避免导入后沿用已保存状态", () => {
    const store = useEditorStore.getState();
    store.rename("已保存赛道");
    store.markSaved();
    expect(useEditorStore.getState().savedSnapshot?.name).toBe("已保存赛道");

    const imported = { ...createTrack({ name: "导入赛道" }) };
    useEditorStore.getState().setTrack(imported);
    const state = useEditorStore.getState();
    expect(state.track.name).toBe("导入赛道");
    expect(state.savedSnapshot).toBeNull();
    expect(state.persisted).toBe(false);
  });

  it("草稿恢复后可标记为编辑中但未丢失存储记录", () => {
    useEditorStore.getState().markSaved();
    const draft = { ...createTrack({ name: "草稿" }) };
    useEditorStore.getState().setTrack(draft);
    useEditorStore.getState().markUnsavedButPersisted();
    expect(useEditorStore.getState().persisted).toBe(true);
    expect(useEditorStore.getState().savedSnapshot).toBeNull();
  });
});

describe("异步保存的竞态防护", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("保存期间内容被修改时不误标为已保存", () => {
    const store = useEditorStore.getState();
    const savedVersion = useEditorStore.getState().track;
    // 模拟保存期间用户继续编辑
    store.addPiece("wave");
    const editedVersion = useEditorStore.getState().track;
    expect(editedVersion).not.toBe(savedVersion);

    useEditorStore.getState().markSaved(savedVersion);
    expect(useEditorStore.getState().savedSnapshot).toBeNull();
    expect(useEditorStore.getState().persisted).toBe(false);
  });

  it("保存的版本仍是当前内容时正常标记已保存", () => {
    const current = useEditorStore.getState().track;
    useEditorStore.getState().markSaved(current);
    expect(useEditorStore.getState().savedSnapshot).toBe(current);
    expect(useEditorStore.getState().persisted).toBe(true);
  });

  it("重复的保存状态同步不再产生新状态", () => {
    useEditorStore.getState().markSaved();
    const saved = useEditorStore.getState();
    useEditorStore.getState().markSaved();
    useEditorStore.getState().markUnsavedButPersisted();
    expect(useEditorStore.getState()).toBe(saved);
    useEditorStore.getState().markUnsaved();
    expect(useEditorStore.getState().persisted).toBe(false);
    const unsaved = useEditorStore.getState();
    useEditorStore.getState().markUnsaved();
    expect(useEditorStore.getState()).toBe(unsaved);
  });
});

describe("拖拽中撤销的状态清理", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("撤销时结束正在进行的拖拽，避免用过期的缓存布局继续移动", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.addPiece("straight-full");
    const uid = useEditorStore.getState().track.pieces[1]!.uid;
    useEditorStore.getState().beginDrag(uid, { x: 0, y: 0 });
    useEditorStore.getState().moveDrag({ x: 100, y: 0 });
    expect(useEditorStore.getState().drag).not.toBeNull();

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().drag).toBeNull();
    // 撤销后继续移动不应产生任何效果
    useEditorStore.getState().moveDrag({ x: 200, y: 0 });
    expect(useEditorStore.getState().drag).toBeNull();
  });

  it("重做时同样结束拖拽", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.undo();
    store.redo();
    const uid = useEditorStore.getState().track.pieces[1]!.uid;
    useEditorStore.getState().beginDrag(uid, { x: 0, y: 0 });
    expect(useEditorStore.getState().drag).not.toBeNull();
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().drag).toBeNull();
  });
});

describe("拖拽中编辑选中模块", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("拖拽中镜像不会被松手时的旧 flip 覆盖", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    const uid = useEditorStore.getState().track.pieces[1]!.uid;
    useEditorStore.getState().beginDrag(uid, { x: 0, y: 0 });
    useEditorStore.getState().moveDrag({ x: 100, y: 0 });
    useEditorStore.getState().toggleFlipSelected();
    expect(useEditorStore.getState().drag).toBeNull();
    useEditorStore.getState().endDrag();
    expect(useEditorStore.getState().track.pieces[1]!.flip).toBe(true);
  });

  it("拖拽中清空赛道会同时结束拖拽", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    const uid = useEditorStore.getState().track.pieces[1]!.uid;
    useEditorStore.getState().beginDrag(uid, { x: 0, y: 0 });
    useEditorStore.getState().clear();
    expect(useEditorStore.getState().drag).toBeNull();
    expect(useEditorStore.getState().track.pieces).toHaveLength(0);
  });
});

describe("载入赛道时清空撤销历史", () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ savedSnapshot: null, persisted: false });
  });

  it("导入赛道后撤销不会跳回上一条赛道", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    const oldId = useEditorStore.getState().track.pieces[0]!.uid;
    const imported = createTrack({ startDefId: "start" });
    imported.name = "导入的赛道";
    useEditorStore.getState().setTrack(imported);
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(0);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().track.pieces[0]!.uid).not.toBe(oldId);
    expect(useEditorStore.getState().track.name).toBe("导入的赛道");
  });

  it("新建赛道后撤销历史为空", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    useEditorStore.getState().newTrack();
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("载入已保存赛道后撤销历史为空", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    useEditorStore.getState().loadTrack(createTrack());
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("外部载入的未保存赛道（如内置赛道副本）不会沿用旧保存状态", () => {
    // 先载入一条已保存赛道，制造「已保存」状态
    useEditorStore.getState().loadTrack(createTrack());
    expect(useEditorStore.getState().persisted).toBe(true);
    // 再载入一个全新 id 的赛道（复制内置赛道走的 setTrack 路径）
    const copy = { ...createTrack(), id: "fresh-copy-id", name: "赛道（副本）" };
    useEditorStore.getState().setTrack(copy);
    const state = useEditorStore.getState();
    expect(state.persisted).toBe(false);
    expect(state.savedSnapshot).toBeNull();
  });
});

describe("S1108渲染器重复设置", () => {
  it("重复设置同一渲染器不触发状态变化", () => {
    const before = useEditorStore.getState();
    before.setRendererId(before.rendererId);
    expect(useEditorStore.getState()).toBe(before);
  });
});

describe("S1111空格平移开关", () => {
  beforeEach(() => useEditorStore.setState({ spacePan: false }));

  it("非布尔值被忽略，保留原状态", () => {
    const before = useEditorStore.getState();
    for (const value of ["yes", 1, null, undefined, {}]) {
      before.setSpacePan(value as never);
    }
    expect(useEditorStore.getState()).toBe(before);
    expect(useEditorStore.getState().spacePan).toBe(false);
  });
});
