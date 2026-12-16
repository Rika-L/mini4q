import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TURN_STEP } from "@/core/model/types";
import { modalPresenceSelector } from "./modal-presence";

const {
  useEffectMock,
  rotateSelectedMock,
  duplicateMock,
  copySelectionMock,
  pasteClipboardMock,
  selectAllMock,
  invertSelectionMock,
  selectRelativeMock,
  focusSelectionMock,
  focusPieceByIndexMock,
  removeSelectedMock,
  nudgeMock,
  setViewModeMock,
  toggleGridMock,
  setGridStepMock,
  cycleGridStepMock,
  toggleLabelsMock,
  toggleMultiSelectModeMock,
  setColorModeMock,
  selectSameTypeMock,
  setTurnModeMock,
  fitToViewMock,
  zoomByMock,
  rotateTrackMock,
  onClearTrackMock,
  onToggleIssuesMock,
  onNextIssueMock,
  onEscapeMock,
  onCycleIssueFilterMock,
  onNavigateIssueMock,
  selectMock,
  onToggleHelpMock,
  onCommandPaletteMock,
  editorStateMock,
} = vi.hoisted(() => ({
  useEffectMock: vi.fn(),
  rotateSelectedMock: vi.fn(),
  duplicateMock: vi.fn(),
  copySelectionMock: vi.fn(),
  pasteClipboardMock: vi.fn(),
  selectAllMock: vi.fn(),
  invertSelectionMock: vi.fn(),
  selectRelativeMock: vi.fn(),
  focusSelectionMock: vi.fn(),
  focusPieceByIndexMock: vi.fn(),
  removeSelectedMock: vi.fn(),
  nudgeMock: vi.fn(),
  setViewModeMock: vi.fn(),
  toggleGridMock: vi.fn(),
  setGridStepMock: vi.fn(),
  cycleGridStepMock: vi.fn(),
  toggleLabelsMock: vi.fn(),
  toggleMultiSelectModeMock: vi.fn(),
  setColorModeMock: vi.fn(),
  selectSameTypeMock: vi.fn(),
  setTurnModeMock: vi.fn(),
  fitToViewMock: vi.fn(),
  zoomByMock: vi.fn(),
  rotateTrackMock: vi.fn(),
  onClearTrackMock: vi.fn(),
  onToggleIssuesMock: vi.fn(),
  onNextIssueMock: vi.fn(),
  onEscapeMock: vi.fn(() => false),
  onCycleIssueFilterMock: vi.fn(),
  onNavigateIssueMock: vi.fn(),
  selectMock: vi.fn(),
  onToggleHelpMock: vi.fn(),
  onCommandPaletteMock: vi.fn(),
  editorStateMock: { gridStep: 10 },
}));

vi.mock("react", () => ({ useEffect: useEffectMock }));
vi.mock("@/state/editor-store", () => ({
  TURN_MODES: ["auto", "right", "left"],
  turnModeOf: (piece: { autoTurn: boolean; flip: boolean }) => piece.autoTurn ? "auto" : piece.flip ? "right" : "left",
  useEditorStore: {
    getState: () => ({
      ...editorStateMock,
      selectedUid: "piece-1",
      select: selectMock,
      rotateSelected: rotateSelectedMock,
      duplicateSelected: duplicateMock,
      copySelection: copySelectionMock,
      pasteClipboard: pasteClipboardMock,
      selectAll: selectAllMock,
      invertSelection: invertSelectionMock,
      selectRelative: selectRelativeMock,
      focusSelection: focusSelectionMock,
      focusPieceByIndex: focusPieceByIndexMock,
      removeSelected: removeSelectedMock,
      nudgeSelection: nudgeMock,
      setViewMode: setViewModeMock,
      toggleGrid: toggleGridMock,
      setGridStep: setGridStepMock,
      cycleGridStep: cycleGridStepMock,
      toggleLabels: toggleLabelsMock,
      toggleMultiSelectMode: toggleMultiSelectModeMock,
      setColorMode: setColorModeMock,
      selectSameType: selectSameTypeMock,
      setTurnMode: setTurnModeMock,
      colorMode: "family",
      track: { pieces: [{ uid: "piece-1", defId: "corner-90", autoTurn: true, flip: false }] },
      fitToView: fitToViewMock,
      zoomBy: zoomByMock,
      rotateTrack: rotateTrackMock,
      viewMode: "2d",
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
    editorStateMock.gridStep = 10;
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
    useEditorShortcuts({ onToggleHelp: onToggleHelpMock, onCommandPalette: onCommandPaletteMock, onClearTrack: onClearTrackMock, onToggleIssues: onToggleIssuesMock, onNextIssue: onNextIssueMock, onEscape: onEscapeMock, onCycleIssueFilter: onCycleIssueFilterMock });
    expect(keydown).toBeTypeOf("function");
  });

  afterEach(() => {
    if (typeof cleanup === "function") cleanup();
    vi.unstubAllGlobals();
    useEffectMock.mockReset();
  });

  function pressQ(): KeyboardEvent {
    return press({ key: "q" });
  }

  function press(init: Partial<KeyboardEvent>): KeyboardEvent {
    const event = {
      key: "",
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      target: { tagName: "BODY", isContentEditable: false },
      preventDefault: vi.fn(),
      ...init,
    } as unknown as KeyboardEvent;
    keydown?.(event);
    return event;
  }

  it("Base UI dialog 打开时不旋转选中模块", () => {
    querySelector.mockReturnValue({ role: "dialog", "data-open": "" });

    pressQ();

    expect(querySelector).toHaveBeenCalledWith(
      modalPresenceSelector(),
    );
    expect(rotateSelectedMock).not.toHaveBeenCalled();
  });

  it("对话框打开时新增的赛道旋转、首尾跳转、删除快捷键均不触发", () => {
    querySelector.mockReturnValue({ role: "dialog", "data-open": "" });

    press({ key: "[", shiftKey: true });
    press({ key: "F2", shiftKey: true });
    press({ key: "Delete" });

    expect(rotateTrackMock).not.toHaveBeenCalled();
    expect(focusPieceByIndexMock).not.toHaveBeenCalled();
    expect(removeSelectedMock).not.toHaveBeenCalled();
  });

  it("原生 dialog[open] 打开时不触发编辑快捷键", () => {
    querySelector.mockReturnValue({ open: true });

    pressQ();

    expect(rotateSelectedMock).not.toHaveBeenCalled();
  });

  it("Shift+方括号按真实浏览器键值旋转整条赛道", () => {
    press({ key: "{", shiftKey: true });
    press({ key: "}", shiftKey: true });

    expect(rotateTrackMock.mock.calls).toEqual([[90], [-90]]);
    expect(selectRelativeMock).not.toHaveBeenCalled();
  });

  it("没有模态时 Q 仍然旋转选中模块", () => {
    const event = pressQ();

    expect(rotateSelectedMock).toHaveBeenCalledOnce();
    expect(rotateSelectedMock).toHaveBeenCalledWith(-TURN_STEP);
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it("Ctrl/⌘+D 复制选中模块，Ctrl/⌘+A 全选，Ctrl/⌘+Shift+A 反选", () => {
    press({ key: "d", ctrlKey: true });
    press({ key: "a", metaKey: true });
    press({ key: "a", ctrlKey: true, shiftKey: true });
    expect(duplicateMock).toHaveBeenCalledOnce();
    expect(selectAllMock).toHaveBeenCalledOnce();
    expect(invertSelectionMock).toHaveBeenCalledOnce();
  });

  it("Ctrl/⌘+C / V 复制与粘贴模块", () => {
    press({ key: "c", ctrlKey: true });
    press({ key: "v", metaKey: true });
    expect(copySelectionMock).toHaveBeenCalledOnce();
    expect(pasteClipboardMock).toHaveBeenCalledOnce();
  });

  it("2D 视图方向键轻推选中模块，Shift 按网格步长", () => {
    if (typeof cleanup === "function") cleanup();
    vi.clearAllMocks();
    useEffectMock.mockImplementation((effect: () => void | (() => void)) => {
      cleanup = effect();
    });
    useEditorShortcuts({});
    press({ key: "ArrowLeft" });
    press({ key: "ArrowUp", shiftKey: true });
    expect(nudgeMock).toHaveBeenNthCalledWith(1, -1, 0);
    expect(nudgeMock).toHaveBeenNthCalledWith(2, 0, 10);
  });

  it("损坏的网格步长回退到 10cm，方向键不会轻推 NaN", () => {
    if (typeof cleanup === "function") cleanup();
    vi.clearAllMocks();
    useEffectMock.mockImplementation((effect: () => void | (() => void)) => {
      cleanup = effect();
    });
    useEditorShortcuts({});
    for (const brokenStep of [Number.NaN, 0, -5, 7, Number.POSITIVE_INFINITY]) {
      editorStateMock.gridStep = brokenStep;
      press({ key: "ArrowUp", shiftKey: true });
    }
    expect(nudgeMock.mock.calls).toEqual([
      [0, 10], [0, 10], [0, 10], [0, 10], [0, 10],
    ]);
  });

  it("问题详情展开时左右键切换筛选而不是轻推模块", () => {
    if (typeof cleanup === "function") cleanup();
    vi.clearAllMocks();
    useEffectMock.mockImplementation((effect: () => void | (() => void)) => {
      cleanup = effect();
    });
    useEditorShortcuts({ onCycleIssueFilter: onCycleIssueFilterMock });
    press({ key: "ArrowLeft" });
    press({ key: "ArrowRight" });
    expect(onCycleIssueFilterMock.mock.calls).toEqual([[-1], [1]]);
    expect(nudgeMock).not.toHaveBeenCalled();
  });

  it("问题详情展开时上下键逐个定位问题而不是轻推模块", () => {
    if (typeof cleanup === "function") cleanup();
    vi.clearAllMocks();
    useEffectMock.mockImplementation((effect: () => void | (() => void)) => {
      cleanup = effect();
    });
    useEditorShortcuts({ onNavigateIssue: onNavigateIssueMock });
    press({ key: "ArrowUp" });
    press({ key: "ArrowDown" });
    expect(onNavigateIssueMock.mock.calls).toEqual([[-1], [1]]);
    expect(nudgeMock).not.toHaveBeenCalled();
  });

  it("数字键切换视图，G/L/M/0/+/- 控制显示、多选与缩放", () => {
    press({ key: "2" });
    press({ key: "3" });
    press({ key: "1" });
    press({ key: "g" });
    press({ key: "l" });
    press({ key: "m" });
    press({ key: "0" });
    press({ key: "+" });
    press({ key: "-" });
    expect(setViewModeMock.mock.calls).toEqual([["3d"], ["canvas"], ["2d"]]);
    expect(toggleGridMock).toHaveBeenCalledOnce();
    expect(toggleLabelsMock).toHaveBeenCalledOnce();
    expect(toggleMultiSelectModeMock).toHaveBeenCalledOnce();
    expect(fitToViewMock).toHaveBeenCalledOnce();
    expect(zoomByMock.mock.calls).toEqual([[1.25], [1 / 1.25]]);
  });

  it("Alt+G / Alt+Shift+G 循环网格步长", () => {
    press({ key: "g", altKey: true });
    press({ key: "g", altKey: true, shiftKey: true });
    expect(cycleGridStepMock.mock.calls).toEqual([[1], [-1]]);
    expect(setGridStepMock).not.toHaveBeenCalled();
    expect(toggleGridMock).not.toHaveBeenCalled();
  });

  it("P 显示 / 隐藏问题详情", () => {
    press({ key: "p" });
    press({ key: "p" });
    expect(onToggleIssuesMock).toHaveBeenCalledTimes(2);
  });

  it("Shift+P 定位下一个问题", () => {
    press({ key: "p", shiftKey: true });
    expect(onNextIssueMock).toHaveBeenCalledOnce();
    expect(onToggleIssuesMock).not.toHaveBeenCalled();
  });

  it("Esc 优先交给覆盖层关闭回调，未处理时仍取消选中", () => {
    onEscapeMock.mockReturnValueOnce(true);
    press({ key: "Escape" });
    expect(onEscapeMock).toHaveBeenCalledOnce();
    expect(selectMock).not.toHaveBeenCalled();

    press({ key: "Escape" });
    expect(onEscapeMock).toHaveBeenCalledTimes(2);
    expect(selectMock).toHaveBeenCalledWith(null);
  });

  it("? 与 Ctrl/⌘+/ 打开快捷键说明", () => {
    press({ key: "?", shiftKey: true });
    press({ key: "/", ctrlKey: true });
    expect(onToggleHelpMock).toHaveBeenCalledTimes(2);
  });

  it("C 切换配色模式，S 选中同型号，T 循环弯道转向", () => {
    press({ key: "c" });
    press({ key: "s" });
    press({ key: "t" });
    expect(setColorModeMock).toHaveBeenCalledWith("height");
    expect(selectSameTypeMock).toHaveBeenCalledOnce();
    expect(setTurnModeMock).toHaveBeenCalledWith("right");
  });

  it("Ctrl/⌘+K 打开命令面板", () => {
    press({ key: "k", ctrlKey: true });
    expect(onCommandPaletteMock).toHaveBeenCalledOnce();
  });

  it("[ / ] 选择上一个 / 下一个模块", () => {
    press({ key: "[" });
    press({ key: "]" });
    expect(selectRelativeMock.mock.calls).toEqual([[-1], [1]]);
  });

  it("Shift+[ / ] 整条赛道逆时针 / 顺时针旋转 90°", () => {
    press({ key: "[", shiftKey: true });
    press({ key: "]", shiftKey: true });
    expect(rotateTrackMock.mock.calls).toEqual([[90], [-90]]);
    expect(selectRelativeMock).not.toHaveBeenCalled();
  });

  it("F2 聚焦当前选区", () => {
    press({ key: "F2" });
    expect(focusSelectionMock).toHaveBeenCalledOnce();
  });

  it("Shift+F2 在最后一块和第一块之间跳转", () => {
    press({ key: "F2", shiftKey: true });
    press({ key: "F2", shiftKey: true });
    expect(focusPieceByIndexMock).toHaveBeenCalledTimes(2);
    expect(focusPieceByIndexMock.mock.calls[1]).toEqual([0]);
    expect([0, -1]).toContain(focusPieceByIndexMock.mock.calls[0]?.[0]);
  });

  it("已选中时 Delete 删除当前模块，Shift+Delete 仍只删除当前模块", () => {
    press({ key: "Delete" });
    press({ key: "Delete", shiftKey: true });
    expect(removeSelectedMock).toHaveBeenCalledTimes(2);
    expect(selectAllMock).not.toHaveBeenCalled();
  });

  it("Ctrl/⌘+Shift+Backspace 调用确认清空入口", () => {
    press({ key: "Backspace", ctrlKey: true, shiftKey: true });
    press({ key: "Backspace", metaKey: true, shiftKey: true });
    expect(onClearTrackMock).toHaveBeenCalledTimes(2);
    expect(removeSelectedMock).not.toHaveBeenCalled();
  });
});
