import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const storeState = {
  camera: { scale: 1, x: 0, y: 0 },
  viewport: { width: 800, height: 600 },
  track: { pieces: null },
  drag: null,
};

vi.mock("@/state/editor-store", () => ({
  useEditorStore: Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  ),
  trackWithDrag: (track: unknown) => track,
}));

vi.mock("@/core/geom", () => ({
  buildLayout: () => ({ pieces: [] }),
}));

vi.mock("@/render2d/visual-pick", () => ({
  pickVisualPiece: () => "hit",
}));

import { PieceDropLayer } from "./piece-drop-layer";

function dragOverEvent() {
  return {
    dataTransfer: {
      types: ["application/x-mini4qu-piece"],
      dropEffect: "none",
    },
    clientX: 100,
    clientY: 100,
    currentTarget: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    },
    altKey: false,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    preventDefault: vi.fn(),
  } as never;
}

describe("PieceDropLayer 拖放提示", () => {
  it("赛道模块容器损坏时拖过画布不抛错", () => {
    let handlers: {
      onDragOver: (event: never) => void;
    } | undefined;
    function Probe() {
      const captured = PieceDropLayer({ children: null });
      handlers = captured.props as typeof handlers;
      return null;
    }
    renderToStaticMarkup(createElement(Probe));

    expect(() => handlers!.onDragOver(dragOverEvent())).not.toThrow();
  });
});
