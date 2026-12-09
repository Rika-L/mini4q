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
import { Separator } from "@/components/ui/separator";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { pairingHint } from "@/lib/piece-format";
import { TURN_MODES, TURN_MODE_LABELS, turnModeOf, useCanRedo, useCanUndo, useEditorStore } from "@/state/editor-store";
import { useSelectedDef } from "./piece-library";

/**
 * 编辑工具栏：历史、整条赛道旋转、选中模块的旋转/镜像/转向/反接/删除。
 * 每个按钮都带可见文字，避免纯图标难以理解；需要选中模块的操作在没有选中项时禁用。
 */
export function EditorToolbar() {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const pieceCount = useEditorStore((state) => state.track.pieces.length);
  const clear = useEditorStore((state) => state.clear);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const removeSelected = useEditorStore((state) => state.removeSelected);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const rotateTrack = useEditorStore((state) => state.rotateTrack);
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
      <div className="flex flex-col gap-2">
        {/* 历史与整体操作：这两组与是否选中模块无关 */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[10px] tracking-wide text-muted-foreground">历史</span>
          <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
            <AlertDialogTrigger
              render={<Button size="xs" variant="ghost" aria-label="清空赛道" title="清空赛道（可撤销）" disabled={pieceCount <= 1} />}
            >
              <Eraser className="size-3.5" />
              清空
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

          <Button size="xs" variant="ghost" aria-label="撤销" title="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
            <Undo2 className="size-3.5" />
            撤销
          </Button>
          <Button size="xs" variant="ghost" aria-label="重做" title="重做 (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
            <Redo2 className="size-3.5" />
            重做
          </Button>

          <Separator orientation="vertical" className="mx-1 h-5" />
          <span className="mr-0.5 text-[10px] tracking-wide text-muted-foreground">整体</span>
          <Button
            size="xs"
            variant="outline"
            aria-label="整条赛道逆时针旋转90°"
            title="整条赛道逆时针旋转 90°，所有模块相对位置不变"
            onClick={() => rotateTrack(90)}
          >
            <RotateCcw className="size-3.5" />
            逆90°
          </Button>
          <Button
            size="xs"
            variant="outline"
            aria-label="整条赛道顺时针旋转90°"
            title="整条赛道顺时针旋转 90°，所有模块相对位置不变"
            onClick={() => rotateTrack(-90)}
          >
            <RotateCw className="size-3.5" />
            顺90°
          </Button>
        </div>

        {/* 单模块操作 */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[10px] tracking-wide text-muted-foreground">选中模块</span>
          <Button
            size="xs"
            variant="ghost"
            aria-label="顺旋15°"
            title={`顺时针旋转选中模块 ${TURN_STEP}° (Q)`}
            disabled={!hasSelection}
            onClick={() => rotateSelected(-TURN_STEP)}
          >
            <RotateCw className="size-3.5" />
            顺{TURN_STEP}°
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="逆旋15°"
            title={`逆时针旋转选中模块 ${TURN_STEP}° (E)`}
            disabled={!hasSelection}
            onClick={() => rotateSelected(TURN_STEP)}
          >
            <RotateCcw className="size-3.5" />
            逆{TURN_STEP}°
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="顺旋90°"
            title="顺时针旋转选中模块 90° (Shift+Q)"
            disabled={!hasSelection}
            onClick={() => rotateSelected(-90)}
          >
            顺90°
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="逆旋90°"
            title="逆时针旋转选中模块 90° (Shift+E)"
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
              size="xs"
              variant="ghost"
              aria-label="左右镜像"
              title="左右镜像选中模块 (F)"
              disabled={!hasSelection}
              onClick={toggleFlipSelected}
            >
              <FlipHorizontal2 className="size-3.5" />
              镜像
            </Button>
          )}
          <Button
            size="xs"
            variant={selected?.reverse ? "secondary" : "outline"}
            aria-label="反接坡道"
            title={canReverse ? "反接坡道 (R)：从出口进入，上坡变下坡" : "选中 20/30/45/60° 坡道后可反接"}
            disabled={!hasSelection || !canReverse}
            onClick={toggleReverseSelected}
          >
            <ArrowLeftRight className="size-3.5" />
            {selected?.reverse ? "已反接" : "反接"}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label="删除"
            title="删除选中模块 (Delete)"
            disabled={!hasSelection || isStart}
            onClick={removeSelected}
          >
            <Trash2 className="size-3.5" />
            删除
          </Button>
        </div>
      </div>

      <p className="mt-2 min-w-0 truncate text-xs text-muted-foreground" aria-live="polite">
        {selectionText ? (
          <>
            已选中 <span className="text-foreground">{selectionText}</span>
            {selected && selected.turn !== 0 && <span className="text-foreground"> · 转角 {selected.turn}°</span>}
          </>
        ) : (
          "点击模块库添加，点击画布上的模块选中；右键模块可快捷操作"
        )}
      </p>
      {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
