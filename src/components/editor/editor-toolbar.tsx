"use client";

import { ArrowLeftRight, Eraser, FlipHorizontal2, Redo2, RotateCcw, RotateCw, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { pairingHint } from "@/lib/piece-format";
import { TURN_MODES, TURN_MODE_LABELS, turnModeOf, useCanRedo, useCanUndo, useEditorStore } from "@/state/editor-store";
import { useSelectedDef } from "./piece-library";

/**
 * 编辑工具栏：清空、撤销、重做、顺旋、逆旋、90° 旋转、镜像、反接、删除。
 * 需要选中模块的操作在没有选中项时禁用；起点不能删除。
 */
export function EditorToolbar() {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const pieceCount = useEditorStore((state) => state.track.pieces.length);
  const clear = useEditorStore((state) => state.clear);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const removeSelected = useEditorStore((state) => state.removeSelected);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const selectedDef = useSelectedDef();

  const hasSelection = selectedUid !== null;
  /** 清空前二次确认的开关。这个 AlertDialogAction 只是普通按钮，需要手动关闭对话框 */
  const [confirmClear, setConfirmClear] = useState(false);
  const selectedIndex = useEditorStore((state) => state.track.pieces.findIndex((piece) => piece.uid === state.selectedUid));
  const selected = useEditorStore((state) => state.track.pieces.find((piece) => piece.uid === state.selectedUid) ?? null);
  const isStart = selectedIndex === 0;

  const selectionText = selected && selectedDef ? `第 ${selectedIndex + 1} 个 · ${selectedDef.name}` : null;
  const hint = selectedDef ? pairingHint(selectedDef) ?? selectedDef.note ?? null : null;
  const isCorner = selectedDef ? isTurningPath(selectedDef.path) : false;
  /** 只有带高度剖面的模块需要反接：同一块昆仑坡道正接上坡、反接下坡 */
  const canReverse = selectedDef?.height.kind === "profile" || selectedDef?.height.kind === "slope";
  const turnMode = selected ? turnModeOf(selected) : "auto";
  const nextTurnMode = TURN_MODES[(TURN_MODES.indexOf(turnMode) + 1) % TURN_MODES.length];

  return (
    <div className="border-b px-3 py-2">
      {/* 工具栏挂在右侧窄边栏里，按钮较多时自动换行，避免右侧按钮被裁掉 */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
        <div className="flex flex-wrap items-center gap-1">
          <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
            <AlertDialogTrigger
              render={
                <Button size="icon-sm" variant="ghost" aria-label="清空赛道" title="清空赛道" disabled={pieceCount <= 1} />
              }
            >
              <Eraser className="size-4" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>清空赛道？</AlertDialogTitle>
                <AlertDialogDescription>
                  将删除起点以外的全部 {pieceCount - 1} 个模块。清空后可以用「撤销」恢复。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setConfirmClear(false);
                    clear();
                  }}
                >
                  清空
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Button size="icon-sm" variant="ghost" aria-label="撤销" title="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
            <Undo2 className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="重做"
            title="重做 (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 className="size-4" />
          </Button>
        </div>

        <p className="order-last w-full min-w-0 truncate text-xs text-muted-foreground" aria-live="polite">
          {selectionText ? (
            <>
              已选中 <span className="text-foreground">{selectionText}</span>
              {selected && selected.turn !== 0 && <span className="text-foreground"> · 转角 {selected.turn}°</span>}
            </>
          ) : (
            "点击模块库添加，点击画布上的模块选中"
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="顺旋"
            title={`顺旋：顺时针转 ${TURN_STEP}°`}
            disabled={!hasSelection}
            onClick={() => rotateSelected(-TURN_STEP)}
          >
            <RotateCw className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="逆旋"
            title={`逆旋：逆时针转 ${TURN_STEP}°`}
            disabled={!hasSelection}
            onClick={() => rotateSelected(TURN_STEP)}
          >
            <RotateCcw className="size-4" />
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="顺旋90°"
            title="顺时针旋转 90°"
            disabled={!hasSelection}
            onClick={() => rotateSelected(-90)}
          >
            顺90°
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="逆旋90°"
            title="逆时针旋转 90°"
            disabled={!hasSelection}
            onClick={() => rotateSelected(90)}
          >
            逆90°
          </Button>
          {isCorner && selected ? (
            <Button
              size="xs"
              variant="outline"
              aria-label={`弯道转向：${TURN_MODE_LABELS[turnMode]}，点击切换`}
              title="弯道转向：在自动、向右、向左之间切换"
              disabled={!hasSelection}
              onClick={() => setTurnMode(nextTurnMode)}
            >
              转向 {TURN_MODE_LABELS[turnMode]}
            </Button>
          ) : (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="左右镜像"
              title="左右镜像"
              disabled={!hasSelection}
              onClick={toggleFlipSelected}
            >
              <FlipHorizontal2 className="size-4" />
            </Button>
          )}
          <Button
            size="xs"
            variant={selected?.reverse ? "secondary" : "outline"}
            aria-label="反向连接"
            title={canReverse ? "反接：从出口进入，坡道由下坡变上坡（或反向）" : "选中 20/30/45/60° 坡道后可反接上下坡"}
            disabled={!hasSelection || !canReverse}
            onClick={toggleReverseSelected}
          >
            <ArrowLeftRight className="size-3.5" />
            {selected?.reverse ? "已反接" : "反接坡道"}
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="删除"
            title="删除 (Delete)"
            disabled={!hasSelection || isStart}
            onClick={removeSelected}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
      {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
