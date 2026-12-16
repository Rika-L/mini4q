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

import { pieceDropLabel } from "./piece-drop-hint";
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

describe("pieceDropLabel", () => {
  it("命中模块时区分插到前后", () => {
    expect(pieceDropLabel(2, true, 5)).toBe("插到这块之前");
    expect(pieceDropLabel(2, false, 5)).toBe("插到这块之后");
  });

  it("空白处的文案不谎称命中模块", () => {
    expect(pieceDropLabel(-1, true, 3)).toBe("放到起点之前");
    expect(pieceDropLabel(-1, false, 3)).toBe("接到赛道末尾");
    expect(pieceDropLabel(-1, true, 0)).toBe("放到赛道开头");
    expect(pieceDropLabel(-1, false, 0)).toBe("放到赛道开头");
  });
});
