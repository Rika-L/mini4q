"use client";

import {
  ChevronDown,
  ChevronsLeft,
  ChevronsLeftRight,
  Copy,
  FlipHorizontal2,
  Magnet,
  MousePointer2,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  RotateCw,
  SquareDashedMousePointer,
  Trash2,
  Undo2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { buildLayout, findMisalignments } from "@/core/geom";
import { isTurningPath, TURN_STEP } from "@/core/model/types";
import { pairingHint } from "@/lib/piece-format";
import { GRID_STEPS, TURN_MODES, TURN_MODE_LABELS, turnModeOf, useCanRedo, useCanUndo, useEditorStore, type TurnMode } from "@/state/editor-store";
import { useSelectedDef } from "./piece-library";
import { formatClosureHeightDiff, formatClosureOffset, shouldShowClosureGap } from "./closure-display";
import { formatTurnAngle } from "./turn-display";

export interface EditorToolbarProps {
  onRequestClearTrack?: () => void;
}

/** 编辑命令栏：高频操作保持在单行，低频操作收进「更多」抽屉；所有功能路径保留。 */
export function EditorToolbar({ onRequestClearTrack }: EditorToolbarProps = {}) {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const track = useEditorStore((state) => state.track);
  const pieceCount = track.pieces.length;
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const removeSelected = useEditorStore((state) => state.removeSelected);
  const rotateSelected = useEditorStore((state) => state.rotateSelected);
  const rotateTrack = useEditorStore((state) => state.rotateTrack);
  const autoAlign = useEditorStore((state) => state.autoAlign);
  const focusPieceByIndex = useEditorStore((state) => state.focusPieceByIndex);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const canUndo = useCanUndo();
  const multiSelectMode = useEditorStore((state) => state.multiSelectMode);
  const toggleMultiSelectMode = useEditorStore((state) => state.toggleMultiSelectMode);
  const selectAll = useEditorStore((state) => state.selectAll);
  const invertSelection = useEditorStore((state) => state.invertSelection);
  const selectSameType = useEditorStore((state) => state.selectSameType);
  const focusPiece = useEditorStore((state) => state.focusPiece);
  const duplicateSelected = useEditorStore((state) => state.duplicateSelected);
  const copySelection = useEditorStore((state) => state.copySelection);
  const pasteClipboard = useEditorStore((state) => state.pasteClipboard);
  const clipboardCount = useEditorStore((state) => state.clipboard.length);
  const cycleGridStep = useEditorStore((state) => state.cycleGridStep);
  const selectedCount = useEditorStore((state) => state.selectedIndices().length);
  const canRedo = useCanRedo();
  const selectedDef = useSelectedDef();

  const hasSelection = selectedUid !== null;
  const [moreOpen, setMoreOpen] = useState(false);
  let selectedIndex = -1;
  let selected: (typeof track.pieces)[number] | null = null;
  for (let index = 0; index < track.pieces.length; index++) {
    const piece = track.pieces[index]!;
    if (piece.uid === selectedUid) {
      selectedIndex = index;
      selected = piece;
      break;
    }
  }
  const layout = useMemo(() => buildLayout(track), [track]);
  const misalignmentCount = useMemo(() => findMisalignments(layout).length, [layout]);
  const closure = layout.closure;
  const closureGap = formatClosureOffset(closure.offset);
  const closureHeight = formatClosureHeightDiff(closure.heightDiff);
  // 闭合以拓扑成环为准（与底部状态栏一致）；首尾距离仅对单链赛道有意义。
  const hasClosureGap = shouldShowClosureGap(closure.closed, closure.offset, closure.heightDiff);

  const isCorner = selectedDef ? isTurningPath(selectedDef.path) : false;
  const canReverse = selectedDef?.height.kind === "profile" || selectedDef?.height.kind === "slope";
  const turnMode = selected ? turnModeOf(selected) : "auto";
  const nextTurnMode = TURN_MODES[(TURN_MODES.indexOf(turnMode) + 1) % TURN_MODES.length] as TurnMode;
  const hint = selectedDef ? pairingHint(selectedDef) ?? selectedDef.note ?? null : null;
  const gridStepsText = GRID_STEPS.join(" / ");

  const runAutoAlign = () => {
    const count = autoAlign();
    if (count > 0) {
      toast.success(`已自动对齐 ${count} 处接缝`);
    } else if (hasClosureGap) {
      toast.warning("已刷新布局，但没有可自动修复的接缝", {
        description: `赛道末端距起点 ${closureGap}cm、高差 ${closureHeight}mm；需手动接续或调整弯道，移动单块模块会拆开正常接缝。`,
      });
    } else {
      toast("已刷新整条赛道布局，没有发现需要对齐的模块");
    }
  };

  const selectedTurn = selected ? formatTurnAngle(selected.turn) : 0;
  const status = selected
    ? `${selectedCount > 1 ? `已选 ${selectedCount} 块 · ` : `第 ${selectedIndex + 1} 块 · `}${selectedDef?.name ?? selected.defId}${selectedTurn !== 0 ? ` · 转角 ${selectedTurn}°` : ""}${hint ? ` · ${hint}` : ""}`
    : pieceCount === 0
      ? "从右侧零件库点击第一块模块开始搭建"
      : misalignmentCount > 0
        ? `${misalignmentCount} 处接缝未对齐 · 点击磁铁按钮自动修复`
        : hasClosureGap
          ? `末端距起点 ${closureGap}cm · 高差 ${closureHeight}mm · 需手动接线`
          : closure.closed
            ? `已闭合 · ${closure.loops} 环赛道`
            : "拖动模块排序 · 右键快捷操作 · 更多操作在右上";

  const moreItems: MoreAction[] = [
    { label: "全选模块", detail: "选中赛道上所有模块 (Ctrl/⌘+A)", icon: SquareDashedMousePointer, onClick: selectAll, disabled: pieceCount === 0 },
    { label: "反选模块", detail: "切换为当前未选中的模块 (Ctrl/⌘+Shift+A)", icon: SquareDashedMousePointer, onClick: invertSelection, disabled: pieceCount === 0 },
    { label: "选中所有同型号", detail: "按型号选中赛道上所有相同模块 (S)", icon: SquareDashedMousePointer, onClick: selectSameType, disabled: !hasSelection },
    { label: "跳到选中编号", detail: "选中模块后平移画布到它", icon: MousePointer2, onClick: () => { if (selectedIndex >= 0) focusPiece(selectedIndex); }, disabled: selectedIndex < 0 },
    {
      label: "自动对齐",
      detail: misalignmentCount > 0 ? `可修复 ${misalignmentCount} 处接缝` : "扫描整条赛道的接缝",
      icon: Magnet,
      onClick: runAutoAlign,
    },
    { label: "多选模式", detail: "点选跳选/取消、空白拖动框选；连续选区用 Shift+点击或右键「选到这里」", icon: MousePointer2, active: multiSelectMode, onClick: toggleMultiSelectMode },
    { label: "赛道逆时针 90°", detail: "整条赛道旋转", icon: RotateCcw, onClick: () => rotateTrack(90) },
    { label: "赛道顺时针 90°", detail: "整条赛道旋转", icon: RotateCw, onClick: () => rotateTrack(-90) },
    { label: "增大网格步长", detail: `循环 ${gridStepsText} cm (Alt+G)`, icon: Magnet, onClick: () => cycleGridStep(1) },
    { label: "减小网格步长", detail: `循环 ${gridStepsText} cm (Alt+Shift+G)`, icon: Magnet, onClick: () => cycleGridStep(-1) },
  ];

  if (hasSelection) {
    moreItems.push(
      { label: "复制选中模块", detail: "在选区后插入副本 (Ctrl/⌘+D)", icon: Copy, onClick: duplicateSelected },
      { label: "复制到剪贴板", detail: "可连续粘贴 (Ctrl/⌘+C)", icon: Copy, onClick: copySelection },
      { label: clipboardCount > 0 ? `粘贴（${clipboardCount} 块）` : "粘贴", detail: "粘贴到选中模块之后 (Ctrl/⌘+V)", icon: MousePointer2, disabled: clipboardCount === 0, onClick: pasteClipboard },
      { label: `顺时针旋转 ${TURN_STEP}°`, detail: `快捷键 Q · 旋转选中模块`, icon: RotateCw, onClick: () => rotateSelected(-TURN_STEP) },
      { label: `逆时针旋转 ${TURN_STEP}°`, detail: `快捷键 E · 旋转选中模块`, icon: RotateCcw, onClick: () => rotateSelected(TURN_STEP) },
      { label: "顺时针旋转 90°", detail: "快捷键 Shift+Q", icon: RotateCw, onClick: () => rotateSelected(-90) },
      { label: "逆时针旋转 90°", detail: "快捷键 Shift+E", icon: RotateCcw, onClick: () => rotateSelected(90) },
      { label: "左右镜像", detail: "翻转模块朝向 (F)", icon: FlipHorizontal2, onClick: toggleFlipSelected },
      { label: canReverse ? "反接坡道" : "坡道反接", detail: canReverse ? "上坡变下坡 (R)" : "仅适用于坡道", icon: FlipHorizontal2, disabled: !canReverse, active: selected?.reverse, onClick: toggleReverseSelected },
    );
    if (isCorner) {
      moreItems.push({
        label: `弯道转向：${TURN_MODE_LABELS[turnMode]}`,
        detail: "在自动、右转和左转之间切换",
        icon: ChevronDown,
        onClick: () => setTurnMode(nextTurnMode),
      });
    }
  }
  moreItems.push({ label: "清空赛道", detail: `清除 ${pieceCount} 块模块，可撤销`, icon: Trash2, disabled: pieceCount === 0, danger: true, onClick: () => onRequestClearTrack?.() });

  return (
    <div className="min-w-0 shrink-0 border-b px-2 py-1.5">
      <div className="flex min-w-0 items-center gap-1">
        <ToolButton label="撤销" title="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 className="size-3.5" />
        </ToolButton>
        <ToolButton label="重做" title="重做 (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 className="size-3.5" />
        </ToolButton>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <ToolButton
          label="自动对齐"
          title={misalignmentCount > 0 ? `自动对齐：修复 ${misalignmentCount} 处未对齐的接缝`
            : hasClosureGap ? `自动对齐：末端距起点 ${closureGap}cm、高差 ${closureHeight}mm`
              : "自动对齐：扫描整条赛道的接缝"}
          onClick={runAutoAlign}
        >
          <Magnet className="size-3.5" />
        </ToolButton>
        <ToolButton label="跳到最后一块" title="跳到最后一块并居中 (Shift+F2)" disabled={pieceCount === 0} onClick={() => focusPieceByIndex(-1)}>
          <ChevronsLeftRight className="size-3.5" />
        </ToolButton>
        <ToolButton label="跳到第一块" title="跳到第一块并居中" disabled={pieceCount === 0} onClick={() => focusPieceByIndex(0)}>
          <ChevronsLeft className="size-3.5" />
        </ToolButton>
        <ToolButton
          label={multiSelectMode ? "退出多选模式" : "开启多选模式"}
          title={multiSelectMode ? "退出多选模式 (M) · 点选跳选/取消，空白拖动框选" : "开启多选模式 (M) · 点选跳选/取消，空白拖动框选"}
          active={multiSelectMode}
          onClick={toggleMultiSelectMode}
        >
          <MousePointer2 className="size-3.5" />
        </ToolButton>
        {hasSelection ? (
          <>
            <ToolButton label="复制" title="复制选中模块 (Ctrl+D)" onClick={duplicateSelected}>
              <Copy className="size-3.5" />
            </ToolButton>
            <ToolButton label="左右镜像" title="左右镜像选中模块 (F)" onClick={toggleFlipSelected}>
              <FlipHorizontal2 className="size-3.5" />
            </ToolButton>
            <ToolButton label="删除" title="删除选中模块 (Delete)" onClick={removeSelected}>
              <Trash2 className="size-3.5" />
            </ToolButton>
          </>
        ) : null}
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <button
            type="button"
            aria-label="更多编辑操作"
            title="更多编辑操作"
            onClick={() => setMoreOpen(true)}
            className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="size-3.5" />
            更多
          </button>
          <SheetContent side="right" className="w-[min(18rem,85vw)] max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle>更多编辑操作</SheetTitle>
              <SheetDescription className="sr-only">多选、旋转和镜像等低频操作</SheetDescription>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-4 pb-4">
              {moreItems.map((item) => (
                <MoreButton key={item.label} {...item} onRun={() => { setMoreOpen(false); item.onClick(); }} />
              ))}
            </div>
          </SheetContent>
        </Sheet>
        <span className="ml-auto min-w-0 truncate pl-2 text-[10px] text-muted-foreground" aria-live="polite">
          {status}
        </span>
      </div>

    </div>
  );
}

interface MoreAction {
  label: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
}

function MoreButton({ label, detail, icon: Icon, active, disabled, danger, onRun }: MoreAction & { onRun: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onRun}
      className={`flex min-h-11 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 ${active ? "bg-muted" : ""} ${danger ? "text-red-600" : ""}`}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{detail}</span>
      </span>
    </button>
  );
}

/** 紧凑图标按钮：tooltip 展示完整说明与快捷键 */
function ToolButton({ label, title, disabled, active, onClick, children }: { label: string; title: string; disabled?: boolean; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button size="icon-sm" variant={active ? "secondary" : "ghost"} aria-label={label} title={title} disabled={disabled} onClick={onClick} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom" className="hidden text-xs sm:block">{title}</TooltipContent>
    </Tooltip>
  );
}
