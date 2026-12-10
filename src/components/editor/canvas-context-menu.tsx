"use client";

import { useEffect, useRef } from "react";
import { getPieceDef } from "@/core/catalog";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { TURN_MODE_LABELS, TURN_MODES, turnModeOf, useEditorStore } from "@/state/editor-store";

export interface CanvasContextMenuProps {
  /** 相对画布左上角的屏幕坐标 */
  x: number;
  y: number;
  uid: string;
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
export function CanvasContextMenu({ x, y, uid, onClose }: CanvasContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pieces = useEditorStore((state) => state.track.pieces);
  const viewport = useEditorStore((state) => state.viewport);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const removeSelected = useEditorStore((state) => state.removeSelected);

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

  const run = (action: () => void) => {
    action();
    onClose();
  };

  // 菜单在画布容器内绝对定位，靠近边缘时收回来，避免被裁掉。
  const left = Math.max(4, Math.min(x, viewport.width - 200));
  // 弯道多一行「转向」菜单项，按最多 9 项预留高度，避免贴近底边时被裁掉
  const top = Math.max(4, Math.min(y, viewport.height - 322));

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="模块快捷操作"
      className="absolute z-50 w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg"
      style={{ left, top }}
      onContextMenu={(event) => event.preventDefault()}
    >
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
      <MenuItem label="删除模块" shortcut="Del" onClick={() => run(removeSelected)} />
    </div>
  );
}
