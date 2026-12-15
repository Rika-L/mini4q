import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const storeState = {
  selectedUid: null,
  clipboard: [],
  multiSelectMode: false,
  colorMode: "family",
  gridStep: 10,
  track: { pieces: null },
};

vi.mock("@/state/editor-store", () => ({
  TURN_MODES: ["auto", "right", "left"],
  turnModeOf: () => "auto",
  useCanUndo: () => false,
  useCanRedo: () => false,
  useEditorStore: Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  ),
}));

import { CommandPalette } from "./command-palette";

describe("CommandPalette 损坏赛道", () => {
  it("赛道模块容器损坏时不让命令面板渲染抛错", () => {
    for (const pieces of [null, undefined, 42, {}, { length: 3 }]) {
      storeState.track = { pieces } as never;
      expect(() => {
        renderToStaticMarkup(createElement(CommandPalette, { open: true, onOpenChange: () => undefined }));
      }).not.toThrow();
    }
  });
});
