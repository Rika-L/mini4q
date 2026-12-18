import { describe, expect, it } from "vitest";
import { selectionFromIndices, useEditorStore } from "./editor-store";
import { createPiece, createTrack } from "@/core/model/factory";

describe("S1228 选区重建钳制越界下标", () => {
  it("无模块数时保留原有净化行为", () => {
    expect(selectionFromIndices([Number.NaN, 1.5, -2, 3, 3, Number.POSITIVE_INFINITY]))
      .toEqual({ anchor: 3, head: 3 });
    expect(selectionFromIndices([Number.NaN, -1, 2.5])).toEqual({ anchor: 0, head: 0 });
  });

  it("提供模块数时丢弃越界下标，不留幽灵锚点", () => {
    expect(selectionFromIndices([99, 100, 200], 3)).toEqual({ anchor: 0, head: 0 });
    expect(selectionFromIndices([0, 2, 99], 3)).toEqual({ anchor: 0, head: 0, extra: [2] });
    expect(selectionFromIndices([1, 2], 3)).toEqual({ anchor: 1, head: 2, extra: [] });
    expect(selectionFromIndices([0, 1], 0)).toEqual({ anchor: 0, head: 0 });
  });

  it("反选/保留选中不会把越界下标写入选区", () => {
    const track = {
      ...createTrack({ startDefId: "start" }),
      pieces: [createPiece("start"), createPiece("straight-full")],
    };
    const store = useEditorStore.getState();
    store.setTrack(track);
    useEditorStore.setState({
      selection: { anchor: 0, head: 0, extra: [0, 1, 5, 999] },
      selectedUid: track.pieces[0]!.uid,
    });
    store.keepOnlySelected();
    const selection = useEditorStore.getState().selection!;
    expect(selection.anchor).toBe(0);
    expect(selection.head).toBeLessThan(track.pieces.length);
    for (const index of selection.extra ?? []) expect(index).toBeLessThan(track.pieces.length);
  });
});
