import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TURN_STEP } from "@/core/model/types";

const { useEffectMock, rotateSelectedMock } = vi.hoisted(() => ({
  useEffectMock: vi.fn(),
  rotateSelectedMock: vi.fn(),
}));

vi.mock("react", () => ({ useEffect: useEffectMock }));
vi.mock("@/state/editor-store", () => ({
  useEditorStore: {
    getState: () => ({
      selectedUid: "piece-1",
      rotateSelected: rotateSelectedMock,
    }),
  },
}));

import { useEditorShortcuts } from "./use-editor-shortcuts";

type KeyHandler = (event: KeyboardEvent) => void;

describe("useEditorShortcuts 模态判定", () => {
  let keydown: KeyHandler | undefined;
  let cleanup: void | (() => void);
  let querySelector: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    keydown = undefined;
    cleanup = undefined;
    querySelector = vi.fn(() => null);

    vi.stubGlobal("document", { querySelector });
    vi.stubGlobal("window", {
      addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === "keydown") keydown = listener as KeyHandler;
      }),
      removeEventListener: vi.fn(),
    });

    useEffectMock.mockImplementation((effect: () => void | (() => void)) => {
      cleanup = effect();
    });
    useEditorShortcuts();
    expect(keydown).toBeTypeOf("function");
  });

  afterEach(() => {
    if (typeof cleanup === "function") cleanup();
    vi.unstubAllGlobals();
    useEffectMock.mockReset();
  });

  function pressQ(): KeyboardEvent {
    const event = {
      key: "q",
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      target: { tagName: "BODY", isContentEditable: false },
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    keydown?.(event);
    return event;
  }

  it("Base UI dialog 打开时不旋转选中模块", () => {
    querySelector.mockReturnValue({ role: "dialog", "data-open": "" });

    pressQ();

    expect(querySelector).toHaveBeenCalledWith(
      '[role="dialog"][data-open], [role="alertdialog"][data-open], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]',
    );
    expect(rotateSelectedMock).not.toHaveBeenCalled();
  });

  it("没有模态时 Q 仍然旋转选中模块", () => {
    const event = pressQ();

    expect(rotateSelectedMock).toHaveBeenCalledOnce();
    expect(rotateSelectedMock).toHaveBeenCalledWith(-TURN_STEP);
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });
});
