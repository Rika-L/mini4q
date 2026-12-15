import { beforeEach, describe, expect, it } from "vitest";
import { createPiece, createTrack } from "@/core/model/factory";
import { useEditorStore } from "./editor-store";

describe("从零件库拖拽落件", () => {
  beforeEach(() => {
    useEditorStore.getState().setTrack(createTrack());
    useEditorStore.temporal.getState().clear();
  });

  it("把零件放到指定世界坐标并选中新模块", () => {
    useEditorStore.getState().addPieceAt("straight-full", { x: 123, y: -45 });
    const state = useEditorStore.getState();
    const piece = state.track.pieces.find((item) => item.uid === state.selectedUid);
    expect(piece?.defId).toBe("straight-full");
    expect(piece?.free).toEqual({ x: 123, y: -45, heading: 0 });
    expect(state.selection).toEqual({ anchor: 0, head: 0 });
  });

  it("拖到已有模块前时插到它前面", () => {
    const first = createPiece("start");
    const second = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [first, second] });
    useEditorStore.getState().addPieceAt("corner-90", { x: 240, y: 80 }, { beforeUid: second.uid });
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.defId)).toEqual(["start", "corner-90", "straight-full"]);
  });

  it("拖到已有模块后时插到它后面", () => {
    const first = createPiece("start");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [first] });
    useEditorStore.getState().addPieceAt("straight-full", { x: 120, y: 0 }, { afterUid: first.uid });
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.defId)).toEqual(["start", "straight-full"]);
  });

  it("未知锚点时追加到末尾而不是丢弃零件", () => {
    const first = createPiece("start");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [first] });
    useEditorStore.getState().addPieceAt("straight-full", { x: 120, y: 0 }, { afterUid: "missing" });
    expect(useEditorStore.getState().track.pieces).toHaveLength(1);
  });

  it("未知零件不会改变赛道", () => {
    const before = useEditorStore.getState().track;
    useEditorStore.getState().addPieceAt("does-not-exist", { x: 0, y: 0 });
    expect(useEditorStore.getState().track).toBe(before);
  });

  it("落点或选项容器缺失时不抛异常且不落件", () => {
    for (const bad of [null, undefined, 42, "point"]) {
      const before = useEditorStore.getState().track;
      expect(() => useEditorStore.getState().addPieceAt("straight-full", bad as never)).not.toThrow();
      expect(useEditorStore.getState().track).toBe(before);
    }
    for (const badOptions of [null, undefined, 42, "options"]) {
      expect(() => useEditorStore.getState().addPieceAt("straight-full", { x: 10, y: 20 }, badOptions as never)).not.toThrow();
    }
  });
});

describe("精确转角", () => {
  beforeEach(() => {
    useEditorStore.getState().setTrack(createTrack());
    useEditorStore.temporal.getState().clear();
  });

  it("把选中模块的转角设成指定角度", () => {
    const piece = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [piece] });
    useEditorStore.getState().select(piece.uid);
    useEditorStore.getState().setSelectedTurn(37.5);
    expect(useEditorStore.getState().track.pieces[0]!.turn).toBeCloseTo(37.5);
  });

  it("角度按 360 度归一化", () => {
    const piece = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [piece] });
    useEditorStore.getState().select(piece.uid);
    useEditorStore.getState().setSelectedTurn(390);
    expect(useEditorStore.getState().track.pieces[0]!.turn).toBeCloseTo(30);
  });

  it("连续选区统一设置转角", () => {
    const first = createPiece("straight-full");
    const second = createPiece("straight-full");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [first, second] });
    useEditorStore.getState().selectRangeByIndex(0, 1);
    useEditorStore.getState().setSelectedTurn(-15);
    expect(useEditorStore.getState().track.pieces.map((piece) => piece.turn)).toEqual([-15, -15]);
  });
});

describe("网格步长", () => {
  beforeEach(() => {
    useEditorStore.setState({ gridStep: 10 });
  });

  it("只接受预设步长", () => {
    useEditorStore.getState().setGridStep(20);
    expect(useEditorStore.getState().gridStep).toBe(20);
    useEditorStore.getState().setGridStep(13);
    expect(useEditorStore.getState().gridStep).toBe(10);
  });
});

describe("聚焦问题模块", () => {
  beforeEach(() => {
    useEditorStore.getState().setTrack(createTrack());
    useEditorStore.temporal.getState().clear();
  });

  it("选中目标模块并把相机移到它的入口与出口中点", () => {
    const start = createPiece("start");
    const target = createPiece("straight-full", { free: { x: 400, y: 200, heading: 0 } });
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [start, target] });
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    useEditorStore.getState().focusPiece(1);
    const state = useEditorStore.getState();
    expect(state.selectedUid).toBe(target.uid);
    expect(state.selection).toEqual({ anchor: 1, head: 1 });
    expect(state.camera.x).toBeCloseTo(460);
    expect(state.camera.y).toBeCloseTo(200);
  });
});
