import { describe, expect, it } from "vitest";
import { useEditorStore } from "./editor-store";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildLayout } from "@/core/geom";

describe("S1244 聚焦选区容忍损坏包围盒", () => {
  it("缓存布局中损坏的包围盒不中断聚焦，相机保持有限", () => {
    const track = {
      ...createTrack({ startDefId: "start" }),
      pieces: [createPiece("start"), createPiece("straight-full")],
    };
    const store = useEditorStore.getState();
    store.setTrack(track);
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    store.selectAll();
    useEditorStore.getState().focusSelection();
    const before = useEditorStore.getState().camera;

    // buildLayout 按 track 引用缓存，store 与测试拿到同一份布局对象；
    // 模拟外部缓存里第一块的包围盒损坏（null / NaN）。
    const layout = buildLayout(track);
    const savedBounds = layout.pieces[0]!.bounds;
    layout.pieces[0]!.bounds = null as never;
    try {
      expect(() => useEditorStore.getState().focusSelection()).not.toThrow();
      const camera = useEditorStore.getState().camera;
      expect(Number.isFinite(camera.x)).toBe(true);
      expect(Number.isFinite(camera.y)).toBe(true);
      expect(camera).not.toBe(before);
    } finally {
      layout.pieces[0]!.bounds = savedBounds;
    }
  });

  it("所有选中模块包围盒都损坏时不改变相机", () => {
    const track = {
      ...createTrack({ startDefId: "start" }),
      pieces: [createPiece("start"), createPiece("straight-full")],
    };
    const store = useEditorStore.getState();
    store.setTrack(track);
    useEditorStore.setState({ viewport: { width: 800, height: 600 } });
    store.selectAll();
    const layout = buildLayout(track);
    const saved = layout.pieces.map((piece) => piece.bounds);
    layout.pieces.forEach((piece) => {
      piece.bounds = { minX: Number.NaN, maxX: 0, minY: 0, maxY: 0 } as never;
    });
    const before = useEditorStore.getState().camera;
    try {
      expect(() => useEditorStore.getState().focusSelection()).not.toThrow();
      expect(useEditorStore.getState().camera).toBe(before);
    } finally {
      layout.pieces.forEach((piece, index) => { piece.bounds = saved[index]!; });
    }
  });
});
