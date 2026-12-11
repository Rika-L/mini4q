"use client";

import { ArrowLeftRight, Eraser, FlipHorizontal2, Magnet, MousePointer2, Redo2, RotateCcw, RotateCw, Trash2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { buildLayout, findMisalignments } from "@/core/geom";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { pairingHint } from "@/lib/piece-format";
import { TURN_MODES, TURN_MODE_LABELS, turnModeOf, useCanRedo, useCanUndo, useEditorStore } from "@/state/editor-store";
import { useSelectedDef } from "./piece-library";

/**
 * 编辑工具栏（紧凑）：历史 / 整体 / 选中模块三组，图标为主、文字精简。
 * 按钮用 tooltip 显示完整说明与快捷键，节省侧栏纵向空间。
 */
export function EditorToolbar() {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const track = useEditorStore((state) => state.track);
  const pieceCount = track.pieces.length;
  const clear = useEditorStore((state) => state.clear);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const removeSelected = useEditorStore((state) => state.removeSelected);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const rotateTrack = useEditorStore((state) => state.rotateTrack);
  const autoAlign = useEditorStore((state) => state.autoAlign);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const canUndo = useCanUndo();
  const multiSelectMode = useEditorStore((state) => state.multiSelectMode);
  const toggleMultiSelectMode = useEditorStore((state) => state.toggleMultiSelectMode);
  const canRedo = useCanRedo();
  const selectedDef = useSelectedDef();

  const hasSelection = selectedUid !== null;
  const [confirmClear, setConfirmClear] = useState(false);
  const selectedIndex = track.pieces.findIndex((piece) => piece.uid === selectedUid);
  const selected = track.pieces.find((piece) => piece.uid === selectedUid) ?? null;
  const layout = useMemo(() => buildLayout(track), [track]);
  const misalignmentCount = useMemo(() => findMisalignments(layout).length, [layout]);
  const closure = layout.closure;
  const closureGap = Math.round(closure.offset);
  const closureHeight = Math.round(closure.heightDiff);
  const hasClosureGap = closureGap > 10 || Math.abs(closureHeight) > 2;

  const isCorner = selectedDef ? isTurningPath(selectedDef.path) : false;
  const canReverse = selectedDef?.height.kind === "profile" || selectedDef?.height.kind === "slope";
  const turnMode = selected ? turnModeOf(selected) : "auto";
  const nextTurnMode = TURN_MODES[(TURN_MODES.indexOf(turnMode) + 1) % TURN_MODES.length];
  const hint = selectedDef ? pairingHint(selectedDef) ?? selectedDef.note ?? null : null;

  return (
    <div className="min-w-0 shrink-0 overflow-hidden border-b px-2 py-1.5">
      {/* 历史 + 整体：与选中项无关 */}
      <div className="flex min-w-0 items-center gap-0.5">
        <ToolButton label="清空赛道" title="清空赛道（可撤销）" disabled={pieceCount === 0} onClick={() => setConfirmClear(true)}>
          <Eraser className="size-3.5" />
        </ToolButton>
        <ToolButton label="撤销" title="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 className="size-3.5" />
        </ToolButton>
        <ToolButton label="重做" title="重做 (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 className="size-3.5" />
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
        <ToolButton
          label="多选模式"
          title="多选模式：点选多个模块，或在空白处拖动框选（手机端无需按 Shift）"
          active={multiSelectMode}
          onClick={toggleMultiSelectMode}
        >
          <MousePointer2 className="size-3.5" />
        </ToolButton>
        <ToolButton label="整条赛道逆时针旋转90°" title="整条赛道逆时针旋转 90°" onClick={() => rotateTrack(90)}>
          <RotateCcw className="size-3.5" />
        </ToolButton>
        <ToolButton label="整条赛道顺时针旋转90°" title="整条赛道顺时针旋转 90°" onClick={() => rotateTrack(-90)}>
          <RotateCw className="size-3.5" />
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
        <ToolButton
          label="自动对齐"
          title={
            misalignmentCount > 0
              ? `自动对齐：修复 ${misalignmentCount} 处没对齐的接缝（可撤销）`
              : hasClosureGap
                ? `自动对齐：尾段距起点 ${closureGap}cm、高差 ${closureHeight}mm，需手动补段或调整坡道`
                : "自动对齐：扫描整条赛道，尝试对齐靠近但未接上的模块"
          }
          onClick={() => {
            const count = autoAlign();
            if (count > 0) {
              toast.success(`已自动对齐 ${count} 处接缝`);
            } else if (hasClosureGap) {
              toast.warning("已刷新布局，但没有可自动修复的接缝", {
                description: `赛道尾段距起点 ${closureGap}cm、高差 ${closureHeight}mm；需手动补段或调整坡道，移动单块模块会拆开正常接缝。`,
              });
            } else {
              toast("已刷新整条赛道布局，没有发现需要对齐的模块");
            }
          }}
        >
          <Magnet className="size-3.5" />
        </ToolButton>
      </div>

      {/* 选中模块操作 */}
      <div className="mt-1 flex min-w-0 items-center gap-0.5">
        <ToolButton label="顺旋15°" title={`顺时针旋转选中模块 ${TURN_STEP}° (Q)`} disabled={!hasSelection} onClick={() => rotateSelected(-TURN_STEP)}>
          <RotateCw className="size-3.5" />
        </ToolButton>
        <ToolButton label="逆旋15°" title={`逆时针旋转选中模块 ${TURN_STEP}° (E)`} disabled={!hasSelection} onClick={() => rotateSelected(TURN_STEP)}>
          <RotateCcw className="size-3.5" />
        </ToolButton>
        <ToolButton label="顺旋90°" title="顺时针旋转 90° (Shift+Q)" disabled={!hasSelection} onClick={() => rotateSelected(-90)}>
          <span className="text-[10px] leading-none">顺90°</span>
        </ToolButton>
        <ToolButton label="逆旋90°" title="逆时针旋转 90° (Shift+E)" disabled={!hasSelection} onClick={() => rotateSelected(90)}>
          <span className="text-[10px] leading-none">逆90°</span>
        </ToolButton>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
        {isCorner && selected && (
          <Button size="xs" variant="outline" className="h-6 px-1.5 text-[10px]" aria-label={`弯道转向：${TURN_MODE_LABELS[turnMode]}`} title={`弯道转向：${TURN_MODE_LABELS[turnMode]}（自动 → 右 → 左）`} disabled={!hasSelection} onClick={() => setTurnMode(nextTurnMode)}>
            {turnMode === "auto" ? "自动" : turnMode === "right" ? "右" : "左"}
          </Button>
        )}
        {/* 镜像与转向三态独立：弯道也能镜像（快捷键 F 与右键菜单均已支持），工具栏不能缺这个入口 */}
        <ToolButton label="左右镜像" title="左右镜像选中模块 (F)" disabled={!hasSelection} onClick={toggleFlipSelected}>
          <FlipHorizontal2 className="size-3.5" />
        </ToolButton>
        <ToolButton label="反接坡道" title={canReverse ? "反接坡道 (R)：从出口进入，上坡变下坡" : "选中 20/30/45/60° 坡道后可反接"} disabled={!hasSelection || !canReverse} onClick={toggleReverseSelected} active={selected?.reverse}>
          <ArrowLeftRight className="size-3.5" />
        </ToolButton>
        <ToolButton label="删除" title="删除选中模块 (Delete)" disabled={!hasSelection} onClick={removeSelected}>
          <Trash2 className="size-3.5" />
        </ToolButton>
      </div>

      {selected ? (
        <p className="mt-1 truncate text-[10px] text-muted-foreground" aria-live="polite">
          第 {selectedIndex + 1} 个 · {selectedDef?.name ?? selected.defId}
          {selected.turn !== 0 && ` · 转角 ${selected.turn}°`}
          {hint && ` · ${hint}`}
        </p>
      ) : pieceCount === 0 ? (
        <p className="mt-1 truncate text-[10px] text-muted-foreground">空画布：从零件库点击第一块模块开始搭建</p>
      ) : misalignmentCount > 0 ? (
        <p className="mt-1 truncate text-[10px] text-muted-foreground">{misalignmentCount} 处接缝未对齐 · 点击上方磁铁按钮自动修复</p>
      ) : hasClosureGap ? (
        <p className="mt-1 truncate text-[10px] text-muted-foreground">尾段距起点 {closureGap}cm · 高差 {closureHeight}mm · 需手动接线</p>
      ) : (
        <p className="mt-1 truncate text-[10px] text-muted-foreground">点击磁铁按钮扫描整条赛道 · 拖动模块排序 · 右键快捷操作</p>
      )}

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空赛道？</AlertDialogTitle>
            <AlertDialogDescription>将删除全部 {pieceCount} 个模块，回到空画布。清空后可以用「撤销」恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmClear(false); clear(); }}>清空</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** 紧凑图标按钮：tooltip 展示完整说明与快捷键 */
function ToolButton({ label, title, disabled, active, onClick, children }: { label: string; title: string; disabled?: boolean; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button size="icon-xs" variant={active ? "secondary" : "ghost"} aria-label={label} title={title} disabled={disabled} onClick={onClick} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">{title}</TooltipContent>
    </Tooltip>
  );
}
