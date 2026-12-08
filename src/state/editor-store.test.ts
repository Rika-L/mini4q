import { beforeEach, describe, expect, it } from "vitest";
import { HISTORY_LIMIT, useEditorStore } from "./editor-store";

/** 每个用例从「只有起点」的赛道开始 */
function reset() {
  const store = useEditorStore.getState();
  store.setTrack({ ...store.track, pieces: store.track.pieces.slice(0, 1) });
  useEditorStore.temporal.getState().clear();
}

describe("编辑动作", () => {
  beforeEach(reset);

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

  it("没有选中项时追加到末尾", () => {
    useEditorStore.getState().select(null);
    useEditorStore.getState().addPiece("wave");
    expect(useEditorStore.getState().track.pieces[1]?.defId).toBe("wave");
  });

  it("旋转与镜像只作用于选中的模块", () => {
    useEditorStore.getState().addPiece("straight-full");
    useEditorStore.getState().rotateSelected(15);
    useEditorStore.getState().toggleFlipSelected();
    expect(useEditorStore.getState().track.pieces[1]).toMatchObject({ turn: 15, flip: true });
    expect(useEditorStore.getState().track.pieces[0]).toMatchObject({ turn: 0, flip: false });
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

  it("删除起点不会生效", () => {
    const store = useEditorStore.getState();
    store.select(store.track.pieces[0].uid);
    store.removeSelected();
    expect(useEditorStore.getState().track.pieces).toHaveLength(1);
  });

  it("清空后只剩起点", () => {
    useEditorStore.getState().addPiece("wave");
    useEditorStore.getState().clear();
    const state = useEditorStore.getState();
    expect(state.track.pieces).toHaveLength(1);
    expect(state.selectedUid).toBeNull();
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
});
