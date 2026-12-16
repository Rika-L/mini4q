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

  it("Ctrl/⌘ 点击取消连续区间中间项", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    store.selectRange(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2, 3]);

    store.toggleSelected(uids[2]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[1]);
  });

  it("toggle off range drops out-of-range extra indices", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[2]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    useEditorStore.setState({
      selection: { anchor: 2, head: 3, extra: [99, -2, Number.NaN, 1.5] },
    });

    expect(() => useEditorStore.getState().toggleSelected(uids[3]!)).not.toThrow();
    expect(useEditorStore.getState().selection).toMatchObject({ anchor: 2, head: 2 });
    expect(useEditorStore.getState().selectedIndices()).toEqual([2]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[2]);
  });

  it("普通点击当前主模块会清掉碎片选区中的额外项", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    useEditorStore.getState().keepOnlySelected();
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[1]);

    useEditorStore.getState().select(uids[1]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1]);
  });

  it("toggle off last range item ignores invalid extra fallback", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[2]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    useEditorStore.setState({
      selection: { anchor: 3, head: 3, extra: [99] },
    });

    expect(() => useEditorStore.getState().toggleSelected(uids[3]!)).not.toThrow();
    expect(useEditorStore.getState().selectedUid).toBeNull();
    expect(useEditorStore.getState().selection).toBeNull();
  });

  it("损坏的非数组 extra 不让 toggleSelected 抛异常", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    for (const extra of [null, 42, "bad", { length: 2 }]) {
      useEditorStore.setState({ selection: { anchor: 1, head: 2, extra } as never });
      expect(() => useEditorStore.getState().toggleSelected(uids[3]!)).not.toThrow();
      expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2, 3]);
    }
  });

  it("损坏的非数组 extra 不影响选区读取与撤销收尾", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    for (const extra of [null, 42, "bad", { length: 2 }]) {
      useEditorStore.setState({ selection: { anchor: 1, head: 2, extra } as never, selectedUid: uids[1]! });
      expect(() => useEditorStore.getState().selectedIndices()).not.toThrow();
      expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2]);
      // beginDrag 内部走 selectedIndicesOf；非数组 extra 不应中断拖拽准备。
      expect(() => useEditorStore.getState().beginDrag(uids[2]!, { x: 0, y: 0 })).not.toThrow();
      useEditorStore.getState().endDrag();
    }
  });

  it("选区端点或额外下标非法时钳制到有效整数下标", () => {
    const store = useEditorStore.getState();
    useEditorStore.setState({
      selection: {
        anchor: Number.NaN,
        head: Number.POSITIVE_INFINITY,
        extra: [1.5, 3, -2, 99, Number.NaN],
      },
    });
    expect(store.selectedIndices()).toEqual([0, 1, 2, 3]);
  });

  it("拖拽按下时非法选区端点与 selectedIndices 一致钳制，不遗漏合法模块", () => {
    const store = useEditorStore.getState();
    useEditorStore.setState({
      selection: {
        anchor: Number.NEGATIVE_INFINITY,
        head: Number.POSITIVE_INFINITY,
        extra: [],
      },
    });
    expect(store.selectedIndices()).toEqual([0, 1, 2, 3]);

    const uids = store.track.pieces.map((piece) => piece.uid);
    expect(() => store.beginDrag(uids[1]!, { x: 0, y: 0 })).not.toThrow();
    expect(useEditorStore.getState().drag?.groupOrigins?.size).toBe(4);
    store.endDrag();
  });

  it("选中同型号可跨区间选择所有相同 defId 的模块", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectSameType();
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2, 3]);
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

  it("整体拖动忽略非有限指针坐标，不污染赛道", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);

    store.beginDrag(uids[1]!, { x: 100, y: 100 });
    for (const world of [
      { x: Number.NaN, y: 150 },
      { x: 150, y: Number.POSITIVE_INFINITY },
      { x: Number.NEGATIVE_INFINITY, y: Number.NEGATIVE_INFINITY },
    ]) {
      store.moveDrag(world);
    }
    store.endDrag();

    const after = useEditorStore.getState().track;
    for (const piece of after.pieces) {
      if (!piece.free) continue;
      expect(Number.isFinite(piece.free.x)).toBe(true);
      expect(Number.isFinite(piece.free.y)).toBe(true);
      expect(Number.isFinite(piece.free.heading)).toBe(true);
    }
    expect(useEditorStore.getState().drag).toBeNull();
  });
});

describe("非连续多选", () => {
  beforeEach(() => setup());

  it("Ctrl/⌘+点击加入离散模块，再点一次移出", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    useEditorStore.getState().toggleSelected(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1]);
  });

  it("取消单选主项时保留离散选择，并以其为首项", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[2]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2, 3]);
    useEditorStore.getState().toggleSelected(uids[1]!);
    expect(useEditorStore.getState().selectedIndices()).toEqual([2, 3]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[2]);
  });

  it("离散选择参与整体旋转与镜像", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    useEditorStore.getState().rotateSelected(15);
    useEditorStore.getState().toggleFlipSelected();
    const pieces = useEditorStore.getState().track.pieces;
    expect(pieces[1]).toMatchObject({ turn: 15, flip: true });
    expect(pieces[3]).toMatchObject({ turn: 15, flip: true });
    expect(pieces[2]).toMatchObject({ turn: 0, flip: false });
  });

  it("离散选择删除后只移除选中的模块", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    useEditorStore.getState().removeSelected();
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.uid)).toEqual([uids[0], uids[2]]);
  });

  it("离散选择拖动时整组一起平移", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    const before = buildLayout(useEditorStore.getState().track).pieces.map((piece) => ({ x: piece.entry.x, y: piece.entry.y }));
    useEditorStore.getState().beginDrag(uids[1]!, { x: before[1]!.x, y: before[1]!.y });
    expect(useEditorStore.getState().drag?.groupOrigins?.size).toBe(2);
    useEditorStore.getState().moveDrag({ x: before[1]!.x + 30, y: before[1]!.y + 20 });
    useEditorStore.getState().endDrag();
    const after = buildLayout(useEditorStore.getState().track).pieces.map((piece) => ({ x: piece.entry.x, y: piece.entry.y }));
    expect(after[1]!.x - before[1]!.x).toBeCloseTo(30, 3);
    expect(after[3]!.x - before[3]!.x).toBeCloseTo(30, 3);
    expect(after[2]!.x).toBeCloseTo(before[2]!.x, 3);
  });
});

describe("S1099同类型选区回归", () => {
  beforeEach(() => setup());

  it("选中同类型模块后保留点击项为主选中", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().selectSameType();

    const state = useEditorStore.getState();
    expect(state.selectedIndices()).toEqual([1, 2, 3]);
    expect(state.selectedUid).toBe(uids[1]);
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

  it("撤销模块改动后保留仍存在的多选模块", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    store.toggleSelected(uids[3]!);
    expect(store.selectedIndices()).toEqual([1, 3]);

    useEditorStore.getState().rotateSelected(15);
    useEditorStore.getState().undo();

    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[3]);
  });

  it("撤销删除后恢复原选中模块", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((piece) => piece.uid);
    store.select(uids[2]!);
    store.toggleSelected(uids[1]!);
    expect(store.selectedIndices()).toEqual([1, 2]);

    store.removeSelected();
    expect(useEditorStore.getState().track.pieces).toHaveLength(2);
    useEditorStore.getState().undo();

    expect(useEditorStore.getState().track.pieces).toHaveLength(4);
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 2]);
    expect(useEditorStore.getState().selectedUid).toBe(uids[2]);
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

  it("从右下往左上拖出的负尺寸框选与正向框选结果一致", () => {
    const store = useEditorStore.getState();
    const track = store.track;
    const bounds = buildLayout(track).pieces.map((piece) => piece.bounds);
    const minX = Math.min(...bounds.map((bound) => bound.minX));
    const maxX = Math.max(...bounds.map((bound) => bound.maxX));
    const minY = Math.min(...bounds.map((bound) => bound.minY));
    const maxY = Math.max(...bounds.map((bound) => bound.maxY));
    const margin = 2;
    const forward = { x: minX - margin, y: minY - margin, w: maxX - minX + margin * 2, h: maxY - minY + margin * 2 };
    store.selectBox(forward);
    const expected = useEditorStore.getState().selectedIndices();
    expect(expected.length).toBeGreaterThan(0);

    store.selectBox({
      x: forward.x + forward.w,
      y: forward.y + forward.h,
      w: -forward.w,
      h: -forward.h,
    });
    expect(useEditorStore.getState().selectedIndices()).toEqual(expected);
  });

  it("框选空白区域清空选区", () => {
    const store = useEditorStore.getState();
    store.addPiece("straight-full");
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    store.selectBox({ x: 5000, y: 5000, w: 10, h: 10 });
    expect(useEditorStore.getState().selection).toBeNull();
    expect(useEditorStore.getState().selectedIndices()).toEqual([]);
  });

  it("框选只命中自由摆放的模块时不连带选中中间的模块", () => {
    const store = useEditorStore.getState();
    const base = createTrack({ startDefId: "start", name: "自由摆放" });
    useEditorStore.getState().setTrack({
      ...base,
      pieces: [
        createPiece("start"),
        createPiece("straight-full", { free: { x: 3000, y: 3000, heading: 0 } }),
        createPiece("straight-full", { free: { x: 200, y: 0, heading: 0 } }),
      ],
    });
    const layout = buildLayout(useEditorStore.getState().track).pieces;
    const firstBounds = layout[0]!.bounds;
    const lastBounds = layout[2]!.bounds;
    const firstRect = {
      x: Math.min(firstBounds.minX, lastBounds.minX),
      y: Math.min(firstBounds.minY, lastBounds.minY),
      w: Math.max(firstBounds.maxX, lastBounds.maxX) - Math.min(firstBounds.minX, lastBounds.minX),
      h: Math.max(firstBounds.maxY, lastBounds.maxY) - Math.min(firstBounds.minY, lastBounds.minY),
    };

    store.selectBox(firstRect);

    expect(useEditorStore.getState().selectedIndices()).toEqual([0, 2]);
  });

  it("Shift 框选加入选区，Alt 框选移出选区", () => {
    const store = useEditorStore.getState();
    store.selectBox({ x: -20, y: -30, w: 120, h: 60 });
    const initial = useEditorStore.getState().selectedIndices();
    expect(initial.length).toBeGreaterThan(0);

    store.select(useEditorStore.getState().track.pieces[0]!.uid);
    store.selectBoxWithMode({ x: 100, y: -30, w: 200, h: 60 }, "add");
    const added = useEditorStore.getState().selectedIndices();
    expect(added.length).toBeGreaterThan(1);
    expect(added).toContain(0);

    store.selectBoxWithMode({ x: -20, y: -30, w: 120, h: 60 }, "remove");
    const removed = useEditorStore.getState().selectedIndices();
    expect(removed).not.toContain(0);
  });
});

describe("选区批量操作", () => {
  beforeEach(() => setup());

  it("全选覆盖所有模块，反选得到补集", () => {
    const store = useEditorStore.getState();
    const total = store.track.pieces.length;
    store.selectAll();
    expect(useEditorStore.getState().selectedIndices()).toEqual([0, 1, 2, 3]);
    store.invertSelection();
    expect(useEditorStore.getState().selectedIndices()).toEqual([]);
    store.select(useEditorStore.getState().track.pieces[1]!.uid);
    store.invertSelection();
    expect(useEditorStore.getState().selectedIndices()).toEqual([0, 2, 3]);
    expect(total).toBe(4);
  });

  it("仅保留选中把离散选择收拢为完整选区", () => {
    const uids = useEditorStore.getState().track.pieces.map((piece) => piece.uid);
    useEditorStore.getState().select(uids[1]!);
    useEditorStore.getState().toggleSelected(uids[3]!);
    useEditorStore.getState().keepOnlySelected();
    expect(useEditorStore.getState().selectedIndices()).toEqual([1, 3]);
    expect(useEditorStore.getState().selection).toEqual({ anchor: 1, head: 1, extra: [3] });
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

  it("多选镜像按解析后的镜像翻转自动转向弯道", () => {
    const base = createTrack();
    useEditorStore.getState().setTrack({
      ...base,
      pieces: [
        createPiece("straight-full", { free: { x: 300, y: -100, heading: 0 } }),
        createPiece("start", { free: { x: 100, y: 0, heading: 0 } }),
        createPiece("corner-90", { free: { x: 100, y: 0, heading: 0 }, autoTurn: true }),
      ],
    });
    const track = useEditorStore.getState().track;
    const resolvedFlip = buildLayout(track).pieces[2]!.flip;
    expect(resolvedFlip).toBe(true);
    expect(track.pieces[2]!.flip).toBe(false);

    useEditorStore.getState().select(track.pieces[1]!.uid);
    useEditorStore.getState().selectRange(track.pieces[2]!.uid);
    useEditorStore.getState().toggleFlipSelected();

    const after = useEditorStore.getState().track.pieces[2]!;
    expect(after.flip).toBe(!resolvedFlip);
    expect(buildLayout(useEditorStore.getState().track).pieces[2]!.flip).toBe(false);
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

  it("拖动中复制时剪贴板保存当前预览位姿，并结束拖拽", () => {
    const track = setup();
    const uids = track.pieces.map((p) => p.uid);
    const store = useEditorStore.getState();
    store.select(uids[1]!);
    store.beginDrag(uids[1]!, { x: 0, y: 0 });
    store.moveDrag({ x: 80, y: 40 });
    const draggedPose = useEditorStore.getState().drag!.pose;

    store.copySelection();

    expect(useEditorStore.getState().drag).toBeNull();
    expect(useEditorStore.getState().clipboard).toHaveLength(1);
    expect(useEditorStore.getState().clipboard[0]!.free).toEqual(draggedPose);
  });

  it("多选转向只作用于弯道，不给直道写入转向数据", () => {
    useEditorStore.getState().setTrack({
      ...createTrack(),
      pieces: [createPiece("straight-full"), createPiece("corner-90"), createPiece("straight-full")],
    });
    const pieces = useEditorStore.getState().track.pieces;
    useEditorStore.getState().selectRangeByIndex(0, 2);
    useEditorStore.getState().setTurnMode("right");
    const after = useEditorStore.getState().track.pieces;
    expect(after[1]).toMatchObject({ autoTurn: false, flip: true });
    expect(after[0]).not.toHaveProperty("autoTurn");
    expect(after[0]!.flip).toBeFalsy();
    expect(after[2]).not.toHaveProperty("autoTurn");
    expect(after[2]!.flip).toBeFalsy();
    expect(pieces[1]!.defId).toBe("corner-90");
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

describe("全选、轻推与复制", () => {
  beforeEach(() => setup());

  it("全选后按方向键整体轻推选区", () => {
    const store = useEditorStore.getState();
    const starts = store.track.pieces.map((_, i) => buildLayout(store.track).pieces[i]!.entry);
    store.selectAll();
    expect(store.selectedIndices()).toEqual([0, 1, 2, 3]);
    store.nudgeSelection(1, -2);
    const next = useEditorStore.getState();
    for (let i = 0; i < 4; i++) {
      expect(next.track.pieces[i]!.free!.x).toBeCloseTo(starts[i]!.x + 1, 6);
      expect(next.track.pieces[i]!.free!.y).toBeCloseTo(starts[i]!.y - 2, 6);
    }
  });

  it("复制选区在末尾插入副本并选中副本", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[1]!);
    store.selectRange(uids[2]!);
    store.duplicateSelected();
    const next = useEditorStore.getState();
    expect(next.track.pieces).toHaveLength(6);
    // 副本插在选区最后一块（下标 2）之后，即下标 3、4
    expect(next.track.pieces.slice(3, 5).map((p) => p.defId)).toEqual(next.track.pieces.slice(1, 3).map((p) => p.defId));
    // 复制后选中新插入的副本，方便立即拖动/旋转刚复制的模块
    expect(next.selectedIndices()).toEqual([3, 4]);
  });

  it("复制保留转角、镜像与自由位姿，并生成全新 uid", () => {
    const store = useEditorStore.getState();
    const target = store.track.pieces[1]!;
    const pose = { x: 12, y: 34, heading: 90 };
    useEditorStore.setState({
      track: {
        ...store.track,
        pieces: store.track.pieces.map((p, i) => i === 1 ? { ...p, turn: 15, flip: true, free: pose } : p),
      },
    });
    useEditorStore.getState().select(target.uid);
    useEditorStore.getState().duplicateSelected();
    // 目标在下标 1，副本插在其后即下标 2
    const clone = useEditorStore.getState().track.pieces[2]!;
    expect(clone.uid).not.toBe(target.uid);
    expect(clone.turn).toBe(15);
    expect(clone.flip).toBe(true);
    expect(clone.free).toEqual(pose);
  });

  it("复制选中模块保留属性，粘贴生成新 uid，连续粘贴错开位置", () => {
    const store = useEditorStore.getState();
    const target = store.track.pieces[1]!;
    const pose = { x: 12, y: 34, heading: 90 };
    useEditorStore.setState({
      track: {
        ...store.track,
        pieces: store.track.pieces.map((piece, index) => index === 1 ? { ...piece, turn: 15, flip: true, free: pose } : piece),
      },
    });
    useEditorStore.getState().select(target.uid);
    useEditorStore.getState().copySelection();

    const clipboard = useEditorStore.getState().clipboard;
    expect(clipboard).toHaveLength(1);
    expect(clipboard[0]).toMatchObject({ defId: target.defId, turn: 15, flip: true, free: pose });
    expect(clipboard[0]!.uid).toBe(target.uid);

    useEditorStore.getState().pasteClipboard();
    const firstPaste = useEditorStore.getState().track.pieces[2]!;
    expect(firstPaste.uid).not.toBe(target.uid);
    expect(firstPaste).toMatchObject({ defId: target.defId, turn: 15, flip: true });
    expect(firstPaste.free).toEqual({ ...pose, x: pose.x + 20, y: pose.y - 20 });

    useEditorStore.getState().pasteClipboard();
    const secondPaste = useEditorStore.getState().track.pieces[3]!;
    expect(secondPaste.uid).not.toBe(firstPaste.uid);
    expect(secondPaste.free).toEqual({ ...pose, x: pose.x + 40, y: pose.y - 40 });
  });

  it("空剪贴板粘贴时轨道与选中项保持不变", () => {
    const store = useEditorStore.getState();
    const uid = store.track.pieces[1]!.uid;
    useEditorStore.getState().select(uid);
    useEditorStore.setState({ clipboard: [], clipboardPastes: 0 });
    const before = useEditorStore.getState().track;

    useEditorStore.getState().pasteClipboard();

    expect(useEditorStore.getState().track).toBe(before);
    expect(useEditorStore.getState().selectedUid).toBe(uid);
  });

  it("方向切换在端点处停留，不会越界", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    store.select(uids[2]!);
    store.selectRelative(1);
    expect(useEditorStore.getState().selectedUid).toBe(uids[3]);
    useEditorStore.getState().selectRelative(1);
    expect(useEditorStore.getState().selectedUid).toBe(uids[3]);
    useEditorStore.getState().selectRelative(-10);
    expect(useEditorStore.getState().selectedUid).toBe(uids[0]);
  });

  it("离散多选后方向切换从当前主选中模块开始", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((piece) => piece.uid);
    store.select(uids[1]!);
    store.toggleSelected(uids[3]!);
    expect(useEditorStore.getState().selectedUid).toBe(uids[3]);

    store.selectRelative(-1);
    expect(useEditorStore.getState().selectedUid).toBe(uids[2]);
  });

  it("非有限的选区下标与步长被钳制，不会取到越界零件", () => {
    const store = useEditorStore.getState();
    const uids = store.track.pieces.map((p) => p.uid);
    useEditorStore.setState({ selection: { anchor: Number.NaN, head: Number.NaN } });
    expect(() => useEditorStore.getState().selectRelative(1)).not.toThrow();
    expect(useEditorStore.getState().selectedUid).toBe(uids[1]);
    expect(() => useEditorStore.getState().selectRangeByIndex(Number.POSITIVE_INFINITY, Number.NaN)).not.toThrow();
    expect(useEditorStore.getState().selectedIndices()).toEqual([0]);
    expect(() => useEditorStore.getState().selectRelative(Number.NaN)).not.toThrow();
    expect(useEditorStore.getState().selectedUid).toBe(uids[0]);
  });
});
