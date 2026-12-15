"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FIVE_LANE_PIECES } from "@/core/catalog/five-lane";
import type { PieceDef } from "@/core/model/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TURN_MODES, turnModeOf, useCanRedo, useCanUndo, useEditorStore } from "@/state/editor-store";
import { categoryLabel } from "@/lib/piece-format";
import { clampActiveIndex } from "./command-palette-utils";

interface Command {
  id: string;
  label: string;
  detail: string;
  keywords?: string;
  /** 构建命令时一次性生成的小写搜索文本，输入时直接匹配。 */
  searchText?: string;
  disabled?: boolean;
  /** 禁用时显示的原因，避免用户不知道为什么不能执行 */
  disabledHint?: string;
  /** 仅搜索可见：低频文件操作不挤占无搜索时的常用命令 */
  searchOnly?: boolean;
  run: () => void;
}

const ADD_PIECE_COMMANDS: Command[] = FIVE_LANE_PIECES.map((def: PieceDef) => {
  const label = `添加 ${def.name}`;
  const detail = `${categoryLabel(def.category)} · ${def.id}`;
  const keywords = `${def.id} ${def.name}`;
  return {
    id: `add-${def.id}`,
    label,
    detail,
    keywords,
    searchText: `${label} ${detail} ${keywords}`.toLocaleLowerCase(),
    run: () => useEditorStore.getState().addPiece(def.id),
  };
});

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClearTrack?: () => void;
  onSave?: () => void;
  onSaveImage?: () => void;
  onExportFile?: () => void;
  onImportFile?: (file: File) => void;
  onToggleIssues?: () => void;
  onNextIssue?: () => void;
  onToggleHelp?: () => void;
}

/** 命令面板：用关键字查找并执行编辑器动作或添加任意零件（Ctrl/⌘+K） */
export function CommandPalette({ open, onOpenChange, onClearTrack, onSave, onSaveImage, onExportFile, onImportFile, onToggleIssues, onNextIssue, onToggleHelp }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importRequest, setImportRequest] = useState(0);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const clipboardCount = useEditorStore((state) => state.clipboard.length);
  const multiSelectMode = useEditorStore((state) => state.multiSelectMode);
  const colorMode = useEditorStore((state) => state.colorMode);
  const gridStep = useEditorStore((state) => state.gridStep);
  const track = useEditorStore((state) => state.track);
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();

  const commands = useMemo<Command[]>(() => {
    const store = useEditorStore.getState();
    const hasSelection = !!selectedUid;
    const actions: Command[] = [
      { id: "save", label: "保存赛道", detail: "Ctrl/⌘+S", keywords: "save track 保存", searchOnly: true, run: () => onSave?.() },
      { id: "save-image", label: "保存图片（PNG）", detail: "导出当前赛道画面", keywords: "save image png screenshot 保存图片", disabled: !onSaveImage, disabledHint: "当前视图不可用", searchOnly: true, run: () => onSaveImage?.() },
      { id: "export-file", label: "导出赛道文件", detail: "下载 .mini4qu.json", keywords: "export file json 导出文件", disabled: !onExportFile || track.pieces.length === 0, disabledHint: "赛道为空", searchOnly: true, run: () => onExportFile?.() },
      { id: "import-file", label: "导入赛道文件", detail: "从 .mini4qu.json 导入", keywords: "import file json 导入文件", disabled: !onImportFile, disabledHint: "当前视图不可用", searchOnly: true, run: () => setImportRequest((value) => value + 1) },
      { id: "undo", label: "撤销", detail: "Ctrl/⌘+Z", keywords: "undo", disabled: !canUndo, disabledHint: "没有可撤销的操作", run: () => store.undo() },
      { id: "redo", label: "重做", detail: "Ctrl/⌘+Shift+Z", keywords: "redo", disabled: !canRedo, disabledHint: "没有可重做的操作", run: () => store.redo() },
      { id: "select-all", label: "全选模块", detail: "Ctrl/⌘+A", keywords: "select all", run: () => store.selectAll() },
      { id: "invert-selection", label: "反选模块", detail: "切换选区", keywords: "invert selection", run: () => store.invertSelection() },
      { id: "select-previous", label: "选择上一个模块", detail: "[", keywords: "select previous piece", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.selectRelative(-1) },
      { id: "select-next", label: "选择下一个模块", detail: "]", keywords: "select next piece", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.selectRelative(1) },
      { id: "select-same-type", label: "选中所有同型号模块", detail: "S", keywords: "select same type defId", disabled: !selectedUid, disabledHint: "需先选中模块", run: () => store.selectSameType() },
      { id: "multi-select", label: multiSelectMode ? "关闭多选模式" : "开启多选模式", detail: "M · 点选跳选 + 空白框选", keywords: "multi select toggle", run: () => store.toggleMultiSelectMode() },
      { id: "keep-selected", label: "仅保留选中", detail: "收拢选区", keywords: "keep selected", disabled: !selectedUid, disabledHint: "需先选中模块", run: () => store.keepOnlySelected() },
      { id: "rotate-track-ccw", label: "赛道逆时针 90°", detail: "Shift+[", keywords: "rotate track counterclockwise whole 赛道旋转 逆时针 整条", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.rotateTrack(90) },
      { id: "rotate-track-cw", label: "赛道顺时针 90°", detail: "Shift+]", keywords: "rotate track clockwise whole 赛道旋转 顺时针 整条", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.rotateTrack(-90) },
      { id: "copy", label: "复制模块到剪贴板", detail: "Ctrl/⌘+C", keywords: "copy clipboard", disabled: !hasSelection, disabledHint: "需先选中模块", run: () => store.copySelection() },
      { id: "paste", label: clipboardCount > 0 ? `粘贴模块（${clipboardCount} 块）` : "粘贴模块", detail: "Ctrl/⌘+V", keywords: "paste clipboard", disabled: clipboardCount === 0, disabledHint: "剪贴板为空", run: () => store.pasteClipboard() },
      { id: "auto-align", label: "自动对齐接缝", detail: "扫描并修复接缝", keywords: "align magnet", run: () => { store.autoAlign(); } },
      { id: "clear-track", label: "清空赛道", detail: "Ctrl/⌘+Shift+Backspace", keywords: "clear reset empty track 清空 全部删除", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => onClearTrack?.() },
      { id: "fit", label: "适应窗口", detail: "0", keywords: "zoom fit", run: () => store.fitToView() },
      { id: "focus-selection", label: "聚焦选中模块", detail: "F2", keywords: "focus selection zoom", disabled: !selectedUid, disabledHint: "需先选中模块", run: () => store.focusSelection() },
      { id: "focus-first", label: "跳到第一块", detail: "Shift+F2", keywords: "jump first piece start", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.focusPieceByIndex(0) },
      { id: "focus-last", label: "跳到最后一块", detail: "Shift+F2", keywords: "jump last piece end", disabled: track.pieces.length === 0, disabledHint: "赛道为空", run: () => store.focusPieceByIndex(-1) },
      { id: "grid", label: "切换网格", detail: "G", keywords: "grid", run: () => store.toggleGrid() },
      { id: "toggle-issues", label: "显示 / 隐藏问题详情", detail: "P", keywords: "issues errors warnings 问题 错误 警告 详情", disabled: !onToggleIssues, disabledHint: "当前视图不可用", run: () => onToggleIssues?.() },
      { id: "next-issue", label: "定位下一个问题", detail: "Shift+P", keywords: "next issue locate error warning 下一个 问题 定位", disabled: !onNextIssue, disabledHint: "当前视图不可用", run: () => onNextIssue?.() },
      { id: "grid-step-next", label: `增大网格步长（当前 ${gridStep}cm）`, detail: "Alt+G", keywords: "grid step increase larger", run: () => {
        store.cycleGridStep(1);
      } },
      { id: "grid-step-prev", label: "减小网格步长", detail: "Alt+Shift+G", keywords: "grid step decrease smaller", run: () => {
        store.cycleGridStep(-1);
      } },
      { id: "labels", label: "切换难点标注", detail: "L", keywords: "labels", run: () => store.toggleLabels() },
      { id: "color-mode", label: colorMode === "family" ? "切换到高度配色" : "切换到家族配色", detail: "C", keywords: "color mode height family", run: () => store.setColorMode(colorMode === "family" ? "height" : "family") },
      { id: "turn-mode", label: "循环弯道转向模式", detail: "T", keywords: "turn mode auto right left", disabled: !selectedUid, disabledHint: "需先选中模块", run: () => {
        const piece = store.track.pieces.find((item) => item.uid === store.selectedUid);
        const mode = piece ? turnModeOf(piece) : "auto";
        store.setTurnMode(TURN_MODES[(TURN_MODES.indexOf(mode) + 1) % TURN_MODES.length]!);
      } },
      { id: "view-2d", label: "切换到 2D 编辑", detail: "1", keywords: "2d view", run: () => store.setViewMode("2d") },
      { id: "view-3d", label: "切换到 3D 预览", detail: "2", keywords: "3d view", run: () => store.setViewMode("3d") },
      { id: "view-canvas", label: "切换到 Canvas 画法", detail: "3", keywords: "canvas view", run: () => store.setViewMode("canvas") },
      { id: "shortcuts", label: "快捷键说明", detail: "? / Ctrl/⌘+/", keywords: "help shortcuts keys 快捷键 帮助", disabled: !onToggleHelp, disabledHint: "当前视图不可用", run: () => onToggleHelp?.() },
    ];
    if (hasSelection) {
      actions.push(
        { id: "duplicate", label: "复制选中模块", detail: "Ctrl/⌘+D", keywords: "copy duplicate", run: () => store.duplicateSelected() },
        { id: "delete", label: "删除选中模块", detail: "Del", keywords: "delete remove", run: () => store.removeSelected() },
        { id: "rotate-cw", label: "顺旋 15°", detail: "Q", keywords: "rotate cw", run: () => store.rotateSelected(-15) },
        { id: "rotate-ccw", label: "逆旋 15°", detail: "E", keywords: "rotate ccw", run: () => store.rotateSelected(15) },
        { id: "flip", label: "左右镜像", detail: "F", keywords: "flip mirror", run: () => store.toggleFlipSelected() },
        { id: "rotate-cw-90", label: "顺时针 90°", detail: "Shift+Q", keywords: "rotate cw 90", run: () => store.rotateSelected(-90) },
        { id: "rotate-ccw-90", label: "逆时针 90°", detail: "Shift+E", keywords: "rotate ccw 90", run: () => store.rotateSelected(90) },
      );
    }
    for (const command of actions) {
      command.searchText = `${command.label} ${command.detail} ${command.keywords ?? ""}`.toLocaleLowerCase();
    }
    return [...actions, ...ADD_PIECE_COMMANDS];
  }, [selectedUid, clipboardCount, multiSelectMode, colorMode, gridStep, track, canUndo, canRedo, onClearTrack, onSave, onSaveImage, onExportFile, onImportFile, onToggleIssues, onNextIssue, onToggleHelp]);

  const normalized = query.trim().toLocaleLowerCase();
  const results = useMemo(() => {
    if (!normalized) {
      const enabled = commands.filter((command) => !command.disabled && !command.searchOnly);
      return enabled.length > 0 ? enabled.slice(0, 12) : commands.slice(0, 12);
    }
    const matches = commands
      .filter((command) => command.searchText!.includes(normalized))
      .slice(0, 20);
    const firstEnabled = matches.findIndex((command) => !command.disabled);
    return firstEnabled > 0 ? [matches[firstEnabled]!, ...matches.slice(0, firstEnabled), ...matches.slice(firstEnabled + 1)] : matches;
  }, [commands, normalized]);

  // 命令数量随编辑状态变化；钳制高亮下标，避免 Enter 取到越界项
  const safeActive = clampActiveIndex(active, results.length);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (importRequest > 0) fileInputRef.current?.click();
  }, [importRequest]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [safeActive, results]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setActive(0);
  };

  const moveActive = (step: number) => {
    if (results.length === 0) return;
    setActive((current) => {
      for (let offset = 1; offset <= results.length; offset++) {
        const next = (current + step * offset + results.length * Math.abs(step)) % results.length;
        if (!results[next]?.disabled) return next;
      }
      return current;
    });
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setQuery("");
      setActive(0);
    }
    onOpenChange(next);
  };

  const run = (command: Command | undefined) => {
    if (!command || command.disabled) return;
    command.run();
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg p-0" showCloseButton={false}>
        <DialogHeader className="sr-only">
          <DialogTitle>命令面板</DialogTitle>
          <DialogDescription>输入命令或零件名称，回车执行</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                moveActive(1);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                moveActive(-1);
              } else if (event.key === "Enter") {
                event.preventDefault();
                run(results[safeActive]);
              }
            }}
            placeholder="输入命令或零件名称…"
            aria-label="搜索命令"
            className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <div role="listbox" aria-label="命令列表" className="max-h-[min(24rem,60dvh)] overflow-y-auto p-1">
          {results.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">没有匹配的命令</p>
          ) : results.map((command, index) => (
            <button
              key={command.id}
              ref={index === safeActive ? activeRef : undefined}
              type="button"
              role="option"
              aria-selected={index === safeActive}
              aria-disabled={command.disabled || undefined}
              disabled={command.disabled}
              onMouseEnter={() => setActive(index)}
              onClick={() => run(command)}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors ${index === safeActive ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
            >
              <span className="min-w-0 flex-1 truncate">{command.label}</span>
              <span className="shrink-0 truncate text-[11px] text-muted-foreground">
                {command.disabled && command.disabledHint ? `${command.disabledHint} · ${command.detail}` : command.detail}
              </span>
              {index === safeActive && <CornerDownLeft className="size-3 shrink-0 text-muted-foreground" aria-hidden />}
            </button>
          ))}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="选择赛道文件"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              onOpenChange(false);
              onImportFile?.(file);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
