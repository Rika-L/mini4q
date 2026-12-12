"use client";

import { useEffect, useRef } from "react";
import { getPieceDef } from "@/core/catalog";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { TURN_MODE_LABELS, TURN_MODES, turnModeOf, useCanRedo, useCanUndo, useEditorStore } from "@/state/editor-store";

export interface CanvasContextMenuProps {
  /** 相对画布左上角的屏幕坐标 */
  x: number;
  y: number;
  uid: string;
  /** 打开菜单前已有连续选区的起点，用于「选到这里」扩展选区 */
  anchor?: number | null;
  onClose: () => void;
}

interface MenuItemProps {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}

function MenuItem({ label, shortcut, disabled, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 rounded px-2 py-1.5 text-left text-xs hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
    >
      <span>{label}</span>
      {shortcut && <span className="text-[10px] text-muted-foreground">{shortcut}</span>}
    </button>
  );
}

/** 2D 画布右键菜单：对当前命中的模块做快捷编辑 */
export function CanvasContextMenu({ x, y, uid, anchor = null, onClose }: CanvasContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pieces = useEditorStore((state) => state.track.pieces);
  const viewport = useEditorStore((state) => state.viewport);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  const duplicateSelected = useEditorStore((state) => state.duplicateSelected);
  const copySelection = useEditorStore((state) => state.copySelection);
  const pasteClipboard = useEditorStore((state) => state.pasteClipboard);
  const clipboardCount = useEditorStore((state) => state.clipboard.length);
  const selectAll = useEditorStore((state) => state.selectAll);
  const invertSelection = useEditorStore((state) => state.invertSelection);
  const keepOnlySelected = useEditorStore((state) => state.keepOnlySelected);
  const selectSameType = useEditorStore((state) => state.selectSameType);
  const focusSelection = useEditorStore((state) => state.focusSelection);
  const selectRangeByIndex = useEditorStore((state) => state.selectRangeByIndex);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const removeSelected = useEditorStore((state) => state.removeSelected);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // 只关菜单，不让全局快捷键同时取消选中
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const piece = pieces.find((item) => item.uid === uid);
  if (!piece) return null;

  const def = getPieceDef(piece.defId);
  const isCorner = def ? isTurningPath(def.path) : false;
  const canReverse = def?.height.kind === "profile" || def?.height.kind === "slope";
  const turnMode = turnModeOf(piece);
  const nextTurnMode = TURN_MODES[(TURN_MODES.indexOf(turnMode) + 1) % TURN_MODES.length]!;
  const pieceIndex = pieces.findIndex((item) => item.uid === uid);

  const run = (action: () => void) => {
    action();
    onClose();
  };

  // 菜单在画布容器内绝对定位，靠近边缘时收回来，避免被裁掉。
  const left = Math.max(4, Math.min(x, viewport.width - 200));
  // 菜单最高不超过可用视口，超出时内部滚动；小屏横屏也不会溢出被裁。
  const maxHeight = Math.max(120, viewport.height - 8);
  const menuHeight = Math.min(560, maxHeight);
  const top = Math.max(4, Math.min(y, Math.max(4, viewport.height - menuHeight - 4)));

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="模块快捷操作"
      className="absolute z-50 w-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg"
      style={{ left, top, maxHeight }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <MenuItem label="撤销" shortcut="Ctrl/⌘+Z" disabled={!canUndo} onClick={() => run(undo)} />
      <MenuItem label="重做" shortcut="Ctrl/⌘+Shift+Z" disabled={!canRedo} onClick={() => run(redo)} />
      <div className="my-1 h-px bg-border" />
      <MenuItem label="顺旋 15°" shortcut="Q" onClick={() => run(() => rotateSelected(-TURN_STEP))} />
      <MenuItem label="逆旋 15°" shortcut="E" onClick={() => run(() => rotateSelected(TURN_STEP))} />
      <MenuItem label="顺旋 90°" shortcut="Shift+Q" onClick={() => run(() => rotateSelected(-90))} />
      <MenuItem label="逆旋 90°" shortcut="Shift+E" onClick={() => run(() => rotateSelected(90))} />
      <div className="my-1 h-px bg-border" />
      {isCorner && (
        <MenuItem
          label={`弯道转向：${TURN_MODE_LABELS[nextTurnMode]}`}
          onClick={() => run(() => setTurnMode(nextTurnMode))}
        />
      )}
      {/* 镜像与转向三态是独立功能：弯道也能手动镜像（工具栏与 F 键均已支持），右键菜单不应隐藏它 */}
      <MenuItem label="左右镜像" shortcut="F" onClick={() => run(toggleFlipSelected)} />
      <MenuItem
        label={piece.reverse ? "取消反接" : "反接坡道"}
        shortcut="R"
        disabled={!canReverse}
        onClick={() => run(toggleReverseSelected)}
      />
      <div className="my-1 h-px bg-border" />
      <MenuItem label="插入同款模块" shortcut="Ctrl+D" onClick={() => run(duplicateSelected)} />
      <MenuItem label="复制到剪贴板" shortcut="Ctrl+C" onClick={() => run(copySelection)} />
      <MenuItem label={clipboardCount > 0 ? `粘贴（${clipboardCount} 块）` : "粘贴"} shortcut="Ctrl+V" disabled={clipboardCount === 0} onClick={() => run(pasteClipboard)} />
      <MenuItem label="全选模块" shortcut="Ctrl+A" onClick={() => run(selectAll)} />
      <MenuItem label="反选模块" onClick={() => run(invertSelection)} />
      <MenuItem label="仅保留选中" onClick={() => run(keepOnlySelected)} />
      <MenuItem label="选中所有同型号" shortcut="S" onClick={() => run(selectSameType)} />
      {pieceIndex >= 0 && (
        <>
          <MenuItem label="选到这里" onClick={() => run(() => selectRangeByIndex(anchor ?? pieceIndex, pieceIndex))} />
          <MenuItem label="从头选到这里" onClick={() => run(() => selectRangeByIndex(0, pieceIndex))} />
          <MenuItem label="聚焦选中模块" shortcut="F2" onClick={() => run(focusSelection)} />
        </>
      )}
      <div className="my-1 h-px bg-border" />
      <MenuItem label="删除模块" shortcut="Del" onClick={() => run(removeSelected)} />
    </div>
  );
}
