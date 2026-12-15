import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let stateIndex = 0;
let states: unknown[] = [];
let setters: Array<(value: unknown) => void> = [];
let effects: Array<() => void | (() => void)> = [];

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void)) => {
      effects.push(effect);
    },
    useState: (initial: unknown) => {
      const index = stateIndex++;
      if (states.length <= index) {
        states[index] = initial;
        setters[index] = (value: unknown) => {
          states[index] = typeof value === "function" ? (value as (previous: unknown) => unknown)(states[index]) : value;
        };
      }
      return [states[index], setters[index]] as const;
    },
  };
});

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: unknown }) => children,
  DialogContent: ({ children }: { children: unknown }) => children,
  DialogHeader: ({ children }: { children: unknown }) => children,
  DialogTitle: ({ children }: { children: unknown }) => children,
  DialogDescription: ({ children }: { children: unknown }) => children,
}));

const storeState: Record<string, unknown> = {
  selectedUid: null,
  clipboard: [],
  multiSelectMode: false,
  colorMode: "family",
  gridStep: 10,
  track: { pieces: [] },
};

vi.mock("@/state/editor-store", () => ({
  TURN_MODES: ["auto", "right", "left"],
  turnModeOf: () => "auto",
  useCanUndo: () => false,
  useCanRedo: () => false,
  useEditorStore: Object.assign(
    (selector: (state: Record<string, unknown>) => unknown) => selector(storeState),
    { getState: () => storeState },
  ),
}));

import { CommandPalette } from "./command-palette";

vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
  callback(0);
  return 1;
});

function render(open: boolean) {
  stateIndex = 0;
  effects = [];
  renderToStaticMarkup(createElement(CommandPalette, { open, onOpenChange: () => undefined }));
  for (const effect of effects) effect();
}

describe("CommandPalette 重新打开时重置状态", () => {
  it("通过父组件再次打开时清空上次的搜索词", () => {
    states = [];
    setters = [];
    render(true);
    const setQuery = setters[0]!;
    setQuery("undo");
    render(false);
    expect(states[0]).toBe("undo");

    render(true);

    expect(states[0]).toBe("");
  });
});
