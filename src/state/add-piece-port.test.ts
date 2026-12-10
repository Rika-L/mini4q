import { beforeEach, describe, expect, it } from "vitest";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildLayout, isPortConnected } from "@/core/geom";
import { useEditorStore } from "./editor-store";

/**
 * 点击模块库添加时，默认接到选中模块的前端（行进方向入口侧），前端被占用才接后端。
 * 前端/后端按赛道行进方向，不看数组顺序。
 */
describe("添加模块接到开放端", () => {
  beforeEach(() => {
    useEditorStore.getState().setTrack(createTrack());
    useEditorStore.temporal.getState().clear();
  });

  /** start 在原点，mid 自由摆到远处（前端断开），tail 顺序接在 mid 之后（后端已连） */
  function openFrontTrack() {
    const start = createPiece("start");
    const mid = createPiece("straight-full", { free: { x: 500, y: 500, heading: 0 } });
    const tail = createPiece("straight-full");
    return { ...createTrack(), pieces: [start, mid, tail] };
  }

  it("前端断开、后端已连时，新模块插到选中模块前面并接上入口", () => {
    const track = openFrontTrack();
    const before = buildLayout(track);
    expect(isPortConnected(before.pieces, 1, "entry")).toBe(false);
    expect(isPortConnected(before.pieces, 1, "exit")).toBe(true);

    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(track.pieces[1]!.uid);
    useEditorStore.getState().addPiece("straight-full");

    const final = useEditorStore.getState().track;
    const newUid = useEditorStore.getState().selectedUid;
    const newIndex = final.pieces.findIndex((piece) => piece.uid === newUid);
    // 新模块位于选中模块之前，选中模块及其后续顺延
    expect(newIndex).toBe(1);
    expect(final.pieces[2]!.uid).toBe(track.pieces[1]!.uid);
    expect(final.pieces[3]!.uid).toBe(track.pieces[2]!.uid);
    // 新模块出口与选中模块入口真正接合（自由摆放的模块也要接上）
    const layout = buildLayout(final);
    expect(isPortConnected(layout.pieces, newIndex, "exit")).toBe(true);
  });

  it("前端已被占用时，新模块接在后端", () => {
    const start = createPiece("start");
    const mid = createPiece("straight-full");
    const track = { ...createTrack(), pieces: [start, mid] };
    const before = buildLayout(track);
    expect(isPortConnected(before.pieces, 1, "entry")).toBe(true);

    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(mid.uid);
    useEditorStore.getState().addPiece("straight-full");

    const final = useEditorStore.getState().track;
    expect(final.pieces.map((piece) => piece.defId)).toEqual(["start", "straight-full", "straight-full"]);
    const layout = buildLayout(final);
    expect(isPortConnected(layout.pieces, 2, "entry")).toBe(true);
  });

  it("弯道插到前端时固定反推镜像，出口仍接上选中模块入口", () => {
    const start = createPiece("start");
    // mid 是弯道，自由摆到远处且前端断开、后端接 tail；弯道默认 autoTurn 会在布局时重新选边
    const mid = createPiece("corner-90", { free: { x: 500, y: 500, heading: 0 } });
    const tail = createPiece("straight-full");
    const track = { ...createTrack(), pieces: [start, mid, tail] };
    const before = buildLayout(track);
    expect(isPortConnected(before.pieces, 1, "entry")).toBe(false);

    useEditorStore.getState().setTrack(track);
    useEditorStore.getState().select(mid.uid);
    useEditorStore.getState().addPiece("corner-90");

    const final = useEditorStore.getState().track;
    const newUid = useEditorStore.getState().selectedUid;
    const newIndex = final.pieces.findIndex((piece) => piece.uid === newUid);
    expect(final.pieces[newIndex]!.autoTurn).toBe(false);
    const layout = buildLayout(final);
    expect(isPortConnected(layout.pieces, newIndex, "exit")).toBe(true);
  });

  it("选中首件（起点）时不插到它前面，保持起点为第一块", () => {
    const start = createPiece("start");
    useEditorStore.getState().setTrack({ ...createTrack(), pieces: [start] });
    useEditorStore.getState().select(start.uid);
    useEditorStore.getState().addPiece("straight-full");

    const pieces = useEditorStore.getState().track.pieces;
    expect(pieces[0]!.defId).toBe("start");
    expect(pieces).toHaveLength(2);
  });
});
