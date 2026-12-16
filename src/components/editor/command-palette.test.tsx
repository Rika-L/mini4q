import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: unknown }) => children,
  DialogContent: ({ children }: { children: unknown }) => children,
  DialogHeader: ({ children }: { children: unknown }) => children,
  DialogTitle: ({ children }: { children: unknown }) => children,
  DialogDescription: ({ children }: { children: unknown }) => children,
}));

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

  it("损坏的网格步长不会在命令标签里显示 NaN", () => {
    storeState.gridStep = Number.NaN;
    const html = renderToStaticMarkup(createElement(CommandPalette, { open: true, onOpenChange: () => undefined }));
    expect(html).not.toBe("");
    expect(html).toContain("当前 10cm");
    expect(html).not.toContain("NaN");
  });
});
