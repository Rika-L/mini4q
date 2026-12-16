"use client";

import { Camera, CircleHelp, Command, Maximize, MousePointerClick, Settings2, ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { toast } from "sonner";
import { Toggle } from "@/components/ui/toggle";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
import { cn } from "@/lib/utils";
import { analyzeTrack } from "@/core/geom";
import { GRID_STEPS, useEditorStore } from "@/state/editor-store";
import { extraSelectedUids } from "@/state/selection";
import { EditorToolbar } from "./editor-toolbar";
import { HeightLegend } from "./height-legend";
import { SelectionInfo } from "./selection-info";
import { EditorHeader } from "./editor-header";
import { useTrackPersistence, exportTrackFile, importTrackFile } from "./use-track-persistence";
import { saveTrackImage } from "./save-image";
import { downloadDataUrl } from "@/lib/download-data-url";
import { safeFileName } from "@/lib/file-name";
import { PiecePanel, QuickBar } from "./piece-library";
import { TrackCanvas } from "./track-canvas";
import { PerfIndicator } from "./perf-indicator";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import { CommandPalette } from "./command-palette";
import { PieceDropLayer } from "./piece-drop-layer";
import { setPerfRendererId, setPerfViewMode } from "@/state/perf-store";
import { usePerfSampler } from "@/state/use-perf-sampler";
import { formatClosureOffset } from "./closure-display";
import { ISSUE_FILTERS, cycleIssueFilter } from "./issue-filter";
import { formatStatusCentimetersAsMeters, formatStatusInteger, formatStatusMeters } from "./status-bar-format";

/** 3D 场景依赖 WebGL，只在浏览器端加载；与闸门 Canvas 同源，不再使用旧的简化建模 */
const EditorVisualScene = dynamic(() => import("./editor-visual-scene").then((module) => module.EditorVisualScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#0f172a] text-xs text-slate-400">正在加载 3D 预览…</div>,
});

/** Canvas 预览复用闸门渲染内核，按需加载以免拖慢默认 2D 视图的首屏 */
const CanvasTrackScene = dynamic(() => import("@/render3d/canvas-scene").then((module) => module.CanvasTrackScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-white text-xs text-slate-400">正在加载 Canvas 预览…</div>,
});

/** 编辑器页面：紧凑工具栏 + 画布 + 统计状态条。右侧编辑面板只在 2D 视图出现。 */
export function EditorShell() {
  const capture3dRef = useRef<(() => string | null) | null>(null);
  const track = useEditorStore((state) => state.track);
  const zoom = useEditorStore((state) => Math.round(state.camera.scale * 100));
  const zoomBy = useEditorStore((state) => state.zoomBy);
  const fitToView = useEditorStore((state) => state.fitToView);
  const showGrid = useEditorStore((state) => state.showGrid);
  const toggleGrid = useEditorStore((state) => state.toggleGrid);
  const gridStep = useEditorStore((state) => state.gridStep);
  const setGridStep = useEditorStore((state) => state.setGridStep);
  const showLabels = useEditorStore((state) => state.showLabels);
  const toggleLabels = useEditorStore((state) => state.toggleLabels);
  const colorMode = useEditorStore((state) => state.colorMode);
  const setColorMode = useEditorStore((state) => state.setColorMode);
  const rendererId = useEditorStore((state) => state.rendererId);
  const hydrateRendererId = useEditorStore((state) => state.hydrateRendererId);
  const viewMode = useEditorStore((state) => state.viewMode);
  const setViewMode = useEditorStore((state) => state.setViewMode);
  const canvasFreeView = useEditorStore((state) => state.canvasFreeView);
  const toggleCanvasFreeView = useEditorStore((state) => state.toggleCanvasFreeView);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const selection = useEditorStore((state) => state.selection);
  // 多选时其余选中模块，传给 3D 视图一起高亮
  const selectedUids = useMemo(() => extraSelectedUids(selection, track.pieces, selectedUid), [selection, track.pieces, selectedUid]);
  const analysis = useMemo(() => analyzeTrack(track), [track]);
  const { save } = useTrackPersistence();
  const newTrack = useEditorStore((state) => state.newTrack);
  const focusPiece = useEditorStore((state) => state.focusPiece);
  // 稳定回调：包装成新箭头函数会让快捷键 effect 每次渲染都重绑监听器
  const handleSaveShortcut = useCallback(() => { void save(); }, [save]);
  const handleSaveImage = useCallback(() => {
    void saveTrackImage(track, { showLabels, colorMode, rendererId, layout: analysis.layout })
      .then((result) => toast.success(result === "shared" ? "已打开系统分享" : "图片已保存"))
      .catch((error: unknown) => toast.error("保存图片失败", { description: error instanceof Error ? error.message : undefined }));
  }, [track, showLabels, colorMode, rendererId, analysis.layout]);
  const handleExportFile = useCallback(() => {
    exportTrackFile(track);
    toast.success("赛道文件已导出");
  }, [track]);
  const handleImportFile = useCallback((file: File) => {
    void importTrackFile(file)
      .then((imported) => {
        useEditorStore.getState().setTrack(imported);
        toast.success(`已导入「${imported.name}」`);
      })
      .catch((error: unknown) => toast.error("导入失败", { description: error instanceof Error ? error.message : undefined }));
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const toggleShortcuts = useCallback(() => setShortcutsOpen((open) => !open), []);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const toggleCommandPalette = useCallback(() => setCommandPaletteOpen((open) => !open), []);
  const [clearTrackRequest, setClearTrackRequest] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [seenClearRequest, setSeenClearRequest] = useState(clearTrackRequest);
  if (clearTrackRequest !== seenClearRequest) {
    setSeenClearRequest(clearTrackRequest);
    if (clearTrackRequest) setConfirmClear(true);
  }
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [issueFilter, setIssueFilter] = useState<"all" | "error" | "warning">("all");
  const requestClearTrack = useCallback(() => setClearTrackRequest((value) => value + 1), []);
  const clearTrack = useEditorStore((state) => state.clear);
  const toggleIssues = useCallback(() => setIssuesOpen((open) => !open), []);
  const handleEscape = useCallback(() => {
    if (!issuesOpen) return false;
    setIssuesOpen(false);
    return true;
  }, [issuesOpen]);
  const cycleFilter = useCallback((direction: -1 | 1) => {
    setIssueFilter((current) => cycleIssueFilter(current, direction));
  }, []);
  usePerfSampler();
  // 客户端挂载后再恢复渲染器选择，避免首屏 SSR/CSR 属性不一致触发 hydration mismatch
  useEffect(() => {
    hydrateRendererId();
  }, [hydrateRendererId]);
  useEffect(() => {
    setPerfViewMode(viewMode);
  }, [viewMode]);
  useEffect(() => {
    setPerfRendererId(rendererId);
  }, [rendererId]);
  const { stats, closure } = analysis.layout;
  const { issues } = analysis;
  const { errors, warnings, actionableIssues } = useMemo(() => {
    const errors: typeof issues = [];
    const warnings: typeof issues = [];
    for (let issueIndex = 0; issueIndex < issues.length; issueIndex++) {
      const issue = issues[issueIndex]!;
      if (issue.level === "error") errors.push(issue);
      else if (issue.level === "warning") warnings.push(issue);
    }
    const actionableIssues: typeof issues = new Array(errors.length + warnings.length);
    for (let index = 0; index < errors.length; index++) actionableIssues[index] = errors[index]!;
    for (let index = 0; index < warnings.length; index++) actionableIssues[errors.length + index] = warnings[index]!;
    return { errors, warnings, actionableIssues };
  }, [issues]);
  // 只有带有效模块下标的问题才能点击定位；闭环整体问题没有归属模块，不能错误定位到第一块。
  const focusableIssue = actionableIssues.find((issue) => issue.pieceIndex !== undefined && issue.pieceIndex >= 0);
  const locatableIssues = () => {
    // 同一模块可能有多条问题，按模块下标去重后只需定位一次。
    const seen = new Set<number>();
    const locatable: typeof actionableIssues = [];
    for (let issueIndex = 0; issueIndex < actionableIssues.length; issueIndex++) {
      const issue = actionableIssues[issueIndex]!;
      if (issueFilter !== "all" && issue.level !== issueFilter) continue;
      if (issue.pieceIndex === undefined || issue.pieceIndex < 0 || seen.has(issue.pieceIndex)) continue;
      seen.add(issue.pieceIndex);
      locatable.push(issue);
    }
    return locatable;
  };
  const nextIssue = useCallback(() => {
    const locatable = locatableIssues();
    if (locatable.length === 0) return;
    const current = useEditorStore.getState().selectedUid;
    const currentIndex = locatable.findIndex((issue) => {
      const uid = track.pieces[issue.pieceIndex!]?.uid;
      return uid === current;
    });
    const next = locatable[(currentIndex + 1) % locatable.length]!;
    focusPiece(next.pieceIndex!);
  }, [actionableIssues, issueFilter, focusPiece, track.pieces]);
  const navigateIssue = useCallback((direction: -1 | 1) => {
    const locatable = locatableIssues();
    if (locatable.length === 0) return;
    const current = useEditorStore.getState().selectedUid;
    const currentIndex = locatable.findIndex((issue) => track.pieces[issue.pieceIndex!]?.uid === current);
    const base = currentIndex < 0 ? (direction > 0 ? -1 : 0) : currentIndex;
    const next = locatable[(base + direction + locatable.length) % locatable.length]!;
    focusPiece(next.pieceIndex!);
  }, [actionableIssues, issueFilter, focusPiece, track.pieces]);
  useEditorShortcuts({ onSave: handleSaveShortcut, onToggleHelp: toggleShortcuts, onCommandPalette: toggleCommandPalette, onClearTrack: requestClearTrack, onToggleIssues: toggleIssues, onNextIssue: nextIssue, onEscape: handleEscape, onCycleIssueFilter: issuesOpen ? cycleFilter : undefined, onNavigateIssue: issuesOpen ? navigateIssue : undefined });

  const closureText = closure.closed
    ? `已闭合 · ${closure.loops} 环`
    : closure.loops > 1
      ? `未闭合 · ${closure.loops} 环`
      : stats.pieceCount > 1
        ? `未成环 · ${formatClosureOffset(closure.offset)}cm`
        : stats.pieceCount === 1
          ? `仅 1 个模块`
          : "空画布";

  const is2d = viewMode === "2d";
  const [viewSettingsOpen, setViewSettingsOpen] = useState(false);

  const capture3d = useCallback(() => {
    const dataUrl = capture3dRef.current?.();
    if (!dataUrl) {
      toast.error("3D 截图失败，请稍后重试");
      return;
    }
    downloadDataUrl(dataUrl, `${safeFileName(track.name)}-3D.png`);
    toast.success("3D 截图已保存");
  }, [track.name]);

  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col overflow-hidden bg-background text-sm sm:h-[calc(100dvh-3.5rem)]">
      <EditorHeader
        actions={{
          save: () => void save(),
          newTrack,
          saveImage: handleSaveImage,
          exportFile: handleExportFile,
          importFile: handleImportFile,
        }}
      />

      {/* 视图栏：只保留视图切换、2D 缩放和统一的「视图设置」入口 */}
      <div className="flex min-h-9 shrink-0 items-center justify-between gap-1.5 border-b px-2 py-1 sm:py-0">
        <div className="flex min-w-0 items-center gap-2">
          <ButtonGroup aria-label="视图切换">
            {(["2d", "3d", "canvas"] as const).map((mode) => (
              <Button
                key={mode}
                size="xs"
                variant={viewMode === mode ? "default" : "ghost"}
                aria-pressed={viewMode === mode}
                title={mode === "2d" ? "2D 编辑" : mode === "3d" ? "3D 预览：拖动环绕，双指缩放，长按平移" : "Canvas 预览：闸门四驱联盟画法"}
                onClick={() => setViewMode(mode)}
              >
                {mode === "2d" ? "2D" : mode === "3d" ? "3D" : "Canvas"}
              </Button>
            ))}
          </ButtonGroup>
          {is2d && (
            <ButtonGroup className="max-sm:hidden">
              <Button size="icon-xs" variant="ghost" aria-label="缩小" title="缩小" onClick={() => zoomBy(1 / 1.25)}>
                <ZoomOut className="size-3.5" />
              </Button>
              <span className="w-10 text-center text-[11px] tabular-nums text-muted-foreground">{zoom}%</span>
              <Button size="icon-xs" variant="ghost" aria-label="放大" title="放大" onClick={() => zoomBy(1.25)}>
                <ZoomIn className="size-3.5" />
              </Button>
              <Button size="icon-xs" variant="ghost" aria-label="适应窗口" title="适应窗口" onClick={fitToView}>
                <Maximize className="size-3.5" />
              </Button>
            </ButtonGroup>
          )}
        </div>

        <div className="flex items-center gap-1">
          {is2d && (
            <div className="flex items-center gap-0.5 sm:hidden">
              <Button size="icon-xs" variant="ghost" aria-label="缩小" title="缩小" onClick={() => zoomBy(1 / 1.25)}>
                <ZoomOut className="size-3.5" />
              </Button>
              <span className="w-9 text-center text-[10px] tabular-nums text-muted-foreground">{zoom}%</span>
              <Button size="icon-xs" variant="ghost" aria-label="放大" title="放大" onClick={() => zoomBy(1.25)}>
                <ZoomIn className="size-3.5" />
              </Button>
              <Button size="icon-xs" variant="ghost" aria-label="适应窗口" title="适应窗口" onClick={fitToView}>
                <Maximize className="size-3.5" />
              </Button>
            </div>
          )}
          {viewMode === "3d" && (
            <Button size="icon-xs" variant="ghost" aria-label="3D 截图" title="保存当前 3D 画面为 PNG" onClick={capture3d}>
              <Camera className="size-3.5" />
            </Button>
          )}
          <Sheet open={viewSettingsOpen} onOpenChange={setViewSettingsOpen}>
            <button
              type="button"
              aria-label="视图设置"
              title="视图设置：着色、难点标注、网格、Canvas 视角"
              onClick={() => setViewSettingsOpen(true)}
              className="flex h-8 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7"
            >
              <Settings2 className="size-3.5" />
              <span className="max-sm:hidden">视图设置</span>
            </button>
            <SheetContent side="right" className="w-[min(20rem,85vw)] max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              <SheetHeader>
                <SheetTitle>视图设置</SheetTitle>
                <SheetDescription className="sr-only">着色方式、标注、网格与预览视角</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 px-4 pb-4">
                <section>
                  <h3 className="mb-2 text-[11px] font-medium text-muted-foreground">着色方式</h3>
                  <ButtonGroup>
                    <Button size="xs" variant={colorMode === "family" ? "secondary" : "ghost"} aria-pressed={colorMode === "family"} title="按模块家族着色" onClick={() => setColorMode("family")}>家族色</Button>
                    <Button size="xs" variant={colorMode === "height" ? "secondary" : "ghost"} aria-pressed={colorMode === "height"} title="按路面高度着色，显示右侧图例" onClick={() => setColorMode("height")}>高度色</Button>
                  </ButtonGroup>
                </section>
                <section>
                  <h3 className="mb-2 text-[11px] font-medium text-muted-foreground">显示内容</h3>
                  <div className="flex flex-col gap-2">
                    <Toggle size="sm" variant="outline" pressed={showLabels} onPressedChange={toggleLabels} title="标出难点模块的名称" className="justify-start text-xs">
                      难点标注
                    </Toggle>
                    {is2d && (
                      <Toggle size="sm" variant="outline" pressed={showGrid} onPressedChange={toggleGrid} title="显示或隐藏 2D 网格" className="justify-start text-xs">
                        显示网格
                      </Toggle>
                    )}
                    {viewMode === "canvas" && (
                      <Toggle size="sm" variant="outline" pressed={canvasFreeView} onPressedChange={toggleCanvasFreeView} title="自由视角：单指旋转、双指缩放与平移" className="justify-start text-xs">
                        自由视角
                      </Toggle>
                    )}
                  </div>
                  {is2d && (
                    <label className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                      网格步长
                      <select
                        value={gridStep}
                        onChange={(event) => setGridStep(Number(event.target.value))}
                        aria-label="网格步长"
                        className="h-7 rounded-md border bg-background px-2 text-xs text-foreground outline-none"
                      >
                        {GRID_STEPS.map((step) => <option key={step} value={step}>{step} cm</option>)}
                      </select>
                    </label>
                  )}
                </section>
                {viewMode !== "2d" && (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {viewMode === "3d" ? "单指拖动环绕 · 双指缩放与平移" : canvasFreeView ? "单指旋转 · 双指缩放与平移" : "固定视角 · 自动适应窗口"}
                  </p>
                )}
              </div>
            </SheetContent>
          </Sheet>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="快捷键说明"
            title="快捷键说明 (?)"
            onClick={toggleShortcuts}
          >
            <CircleHelp className="size-3.5" />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="命令面板"
            title="命令面板 (Ctrl/⌘+K)"
            onClick={toggleCommandPalette}
          >
            <Command className="size-3.5" />
          </Button>
        </div>
      </div>

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        onClearTrack={requestClearTrack}
        onSave={handleSaveShortcut}
        onSaveImage={handleSaveImage}
        onExportFile={handleExportFile}
        onImportFile={handleImportFile}
        onToggleIssues={toggleIssues}
        onNextIssue={nextIssue}
        onToggleHelp={toggleShortcuts}
      />

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空赛道？</AlertDialogTitle>
            <AlertDialogDescription>将删除全部 {track.pieces.length} 块模块，回到空画布。清空后可以用「撤销」恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmClear(false); clearTrack(); }}>清空</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <SheetContent side="right" className="w-[min(24rem,90vw)] max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <SheetTitle>快捷键</SheetTitle>
            <SheetDescription className="sr-only">编辑器键盘操作速查表</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4 text-xs">
            <section>
              <h3 className="mb-2 text-[11px] font-medium text-muted-foreground">编辑</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="font-mono text-muted-foreground">Q / E</dt><dd>顺旋 / 逆旋 15°（Shift 为 90°）</dd>
                <dt className="font-mono text-muted-foreground">F / R</dt><dd>左右镜像 / 反接坡道</dd>
                <dt className="font-mono text-muted-foreground">C</dt><dd>切换家族配色 / 高度配色</dd>
                <dt className="font-mono text-muted-foreground">S</dt><dd>选中赛道上所有同型号模块</dd>
                <dt className="font-mono text-muted-foreground">T</dt><dd>循环切换弯道转向（自动 → 右转 → 左转）</dd>
                <dt className="font-mono text-muted-foreground">Shift+[ / ]</dt><dd>整条赛道逆时针 / 顺时针旋转 90°</dd>
                <dt className="font-mono text-muted-foreground">方向键</dt><dd>轻推选中模块 1cm（Shift 按网格步长）</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + D</dt><dd>复制选中模块</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + C / V</dt><dd>复制 / 粘贴模块（连续粘贴逐次错开 20cm）</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + A</dt><dd>全选模块</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + Shift + A</dt><dd>反选模块</dd>
                <dt className="font-mono text-muted-foreground">Del / Backspace</dt><dd>删除选中模块</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘+Shift+Backspace</dt><dd>清空整条赛道（弹出确认）</dd>
                <dt className="font-mono text-muted-foreground">[ / ]</dt><dd>选择上一个 / 下一个模块</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘+点击</dt><dd>加入或移出选区，支持非连续多选</dd>
                <dt className="font-mono text-muted-foreground">Shift+点击</dt><dd>扩展或收缩连续选区；Shift+拖动空白框选</dd>
                <dt className="font-mono text-muted-foreground">Alt+拖动空白</dt><dd>框选并从当前选区移出</dd>
                <dt className="font-mono text-muted-foreground">鼠标中键拖动 / 空格+滚轮</dt><dd>平移画布，不会选中或拖动模块</dd>
                <dt className="font-mono text-muted-foreground">拖拽零件</dt><dd>从零件库拖到画布指定位置；Alt/Shift/Ctrl/⌘ 插到命中模块前，空白处插到最前</dd>
                <dt className="font-mono text-muted-foreground">右键</dt><dd>模块快捷菜单：复制、粘贴、全选、反选、选到这里</dd>
              </dl>
            </section>
            <section>
              <h3 className="mb-2 text-[11px] font-medium text-muted-foreground">视图</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="font-mono text-muted-foreground">1 / 2 / 3</dt><dd>2D / 3D / Canvas 预览</dd>
                <dt className="font-mono text-muted-foreground">G / L / M</dt><dd>网格 / 难点标注 / 多选模式开关</dd>
                <dt className="font-mono text-muted-foreground">Alt+G / Alt+Shift+G</dt><dd>循环增大 / 减小网格步长</dd>
                <dt className="font-mono text-muted-foreground">P</dt><dd>显示 / 隐藏问题详情列表</dd>
                <dt className="font-mono text-muted-foreground">Shift+P</dt><dd>定位下一个问题（按当前筛选）</dd>
                <dt className="font-mono text-muted-foreground">← / →</dt><dd>问题详情展开时切换全部 / 错误 / 警告筛选</dd>
                <dt className="font-mono text-muted-foreground">↑ / ↓</dt><dd>问题详情展开时逐个定位可修复问题</dd>
                <dt className="font-mono text-muted-foreground">0</dt><dd>适应窗口</dd>
                <dt className="font-mono text-muted-foreground">F2</dt><dd>缩放居中到当前选区</dd>
                <dt className="font-mono text-muted-foreground">Shift+F2</dt><dd>在第一块 / 最后一块之间跳转并居中</dd>
                <dt className="font-mono text-muted-foreground">双击模块</dt><dd>缩放居中到双击的模块</dd>
                <dt className="font-mono text-muted-foreground">+ / −</dt><dd>放大 / 缩小</dd>
              </dl>
            </section>
            <section>
              <h3 className="mb-2 text-[11px] font-medium text-muted-foreground">文件与历史</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + Z</dt><dd>撤销（Shift 重做）</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + Y</dt><dd>重做</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + S</dt><dd>保存赛道</dd>
                <dt className="font-mono text-muted-foreground">Esc</dt><dd>取消选中；改名时放弃本次修改</dd>
                <dt className="font-mono text-muted-foreground">? / Ctrl/⌘ + /</dt><dd>显示本说明</dd>
                <dt className="font-mono text-muted-foreground">Ctrl/⌘ + K</dt><dd>命令面板（动作与添加零件）</dd>
              </dl>
            </section>
            <p className="text-[11px] leading-relaxed text-muted-foreground">输入框、对话框或右键菜单打开时，编辑快捷键自动暂停。</p>
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          {is2d ? (
            <>
              <PieceDropLayer>
                <TrackCanvas />
              </PieceDropLayer>
              <HeightLegend />
              <SelectionInfo layout={analysis.layout} />
            </>
          ) : viewMode === "3d" ? (
            <EditorVisualScene layout={analysis.layout} colorMode={colorMode} selectedUid={selectedUid} selectedUids={selectedUids} showLabels={showLabels} trackId={track.id} captureRef={capture3dRef} />
          ) : (
            <CanvasTrackScene layout={analysis.layout} selectedUid={selectedUid} selectedUids={selectedUids} showLabels={showLabels} freeView={canvasFreeView} colorMode={colorMode} rendererId={rendererId} />
          )}
          {stats.pieceCount === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-6">
              <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg border border-dashed bg-background/90 px-6 py-5 text-center shadow-sm backdrop-blur-sm">
                <span className="grid size-10 place-items-center rounded-full bg-muted">
                  <MousePointerClick className="size-5 text-muted-foreground" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium">空画布</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    <span className="max-sm:hidden">从右侧零件库点击第一块模块开始搭建，也可以先放「起点」再连接直道与弯道。</span>
                    <span className="sm:hidden">从下方零件栏点击或拖拽第一块模块开始搭建，也可以先放「起点」再连接直道与弯道。</span>
                  </p>
                </div>
              </div>
            </div>
          )}
          <PerfIndicator />
        </main>

        {/* 编辑面板只在 2D 视图渲染；3D / Canvas 预览时画布占满宽度 */}
        {is2d && (
          <aside style={{ width: 272, minWidth: 272, maxWidth: 272 }} className="hidden shrink-0 flex-col overflow-hidden border-l md:flex">
            <EditorToolbar onRequestClearTrack={requestClearTrack} />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <PiecePanel />
            </div>
          </aside>
        )}
      </div>

      {/* 手机端：工具条 + 模块快捷栏。手机没有键盘和右键，必须提供编辑操作按钮 */}
      {is2d && (
        <div className="shrink-0 border-t md:hidden">
          <EditorToolbar onRequestClearTrack={requestClearTrack} />
          <QuickBar />
        </div>
      )}

      {/* 统计状态条：单行紧凑显示，错误与警告展开后逐条可定位 */}
      <footer className="relative flex min-h-7 shrink-0 flex-wrap items-center gap-x-4 gap-y-0.5 border-t px-3 py-1 text-[11px] whitespace-nowrap max-sm:pb-[calc(0.25rem+env(safe-area-inset-bottom))]">
        <span
          role={focusableIssue ? "button" : undefined}
          tabIndex={focusableIssue ? 0 : undefined}
          aria-label={focusableIssue ? `定位问题：${focusableIssue.message}` : undefined}
          onClick={focusableIssue ? () => {
            focusPiece(focusableIssue.pieceIndex!);
          } : undefined}
          onKeyDown={focusableIssue ? (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              focusPiece(focusableIssue.pieceIndex!);
            }
          } : undefined}
          className={cn(
            "shrink-0 font-medium",
            closure.closed ? "text-green-600" : errors.length ? "text-red-600" : "text-amber-600",
            focusableIssue && "cursor-pointer hover:underline",
          )}
          title={focusableIssue ? `${focusableIssue.message}（点击定位）` : closureText}
        >
          {closureText}
          {errors.length > 0 && ` · ${errors.length} 错误`}
          {warnings.length > 0 && ` · ${warnings.length} 警告`}
        </span>
        {(errors.length > 0 || warnings.length > 0) && (
          <button
            type="button"
            className="shrink-0 rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-expanded={issuesOpen}
            aria-label={issuesOpen ? "收起问题列表" : "展开问题列表"}
            onClick={() => setIssuesOpen((open) => !open)}
          >
            {issuesOpen ? "收起" : "详情"}
          </button>
        )}
        {issuesOpen && (errors.length > 0 || warnings.length > 0) && (
          <div className="absolute inset-x-0 bottom-full z-40 mb-1 max-h-[min(18rem,55dvh)] overflow-y-auto rounded-t-md border border-b-0 bg-popover p-1 text-popover-foreground shadow-lg whitespace-normal">
            <div className="sticky top-0 z-10 mb-1 flex gap-1 border-b bg-popover pb-1">
              {(["all", "error", "warning"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={issueFilter === filter}
                  className={cn(
                    "rounded px-2 py-0.5 text-[10px]",
                    issueFilter === filter ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                  onClick={() => setIssueFilter(filter)}
                >
                  {filter === "all" ? `全部 ${errors.length + warnings.length}` : filter === "error" ? `错误 ${errors.length}` : `警告 ${warnings.length}`}
                </button>
              ))}
            </div>
            {actionableIssues
              .filter((issue) => issueFilter === "all" || issue.level === issueFilter)
              .map((issue, index) => (
              <button
                key={`${issue.code}-${issue.pieceIndex ?? -1}-${issue.otherIndex ?? -1}-${index}`}
                type="button"
                disabled={issue.pieceIndex === undefined}
                aria-label={`${issue.level === "error" ? "错误" : "警告"}：${issue.message}${issue.pieceIndex === undefined ? "（整体）" : `（第 ${issue.pieceIndex + 1} 块）`}`}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent disabled:cursor-default disabled:opacity-60"
                onClick={() => {
                  if (issue.pieceIndex === undefined) return;
                  focusPiece(issue.pieceIndex);
                  setIssuesOpen(false);
                }}
              >
                <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium", issue.level === "error" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700")}>
                  {issue.level === "error" ? "错误" : "警告"}
                </span>
                <span className="min-w-0 flex-1">{issue.message}</span>
                <span className="shrink-0 text-muted-foreground">{issue.pieceIndex === undefined ? "整体" : `第 ${issue.pieceIndex + 1} 块`}</span>
              </button>
            ))}
          </div>
        )}
        <span className="shrink-0 text-muted-foreground">模块 <span className="font-medium tabular-nums text-foreground">{formatStatusInteger(stats.pieceCount)}</span></span>
        <span className="shrink-0 text-muted-foreground">长 <span className="font-medium tabular-nums text-foreground">{formatStatusMeters(stats.totalLength, 2)}m</span></span>
        <span className="shrink-0 text-muted-foreground">场地 <span className="font-medium tabular-nums text-foreground">{formatStatusCentimetersAsMeters(stats.footprint.w, 1)}×{formatStatusCentimetersAsMeters(stats.footprint.h, 1)}m</span></span>
        <span className="shrink-0 text-muted-foreground">高 <span className="font-medium tabular-nums text-foreground">{formatStatusInteger(stats.maxHeight)}mm</span></span>
        <span className="shrink-0 text-muted-foreground">难点 <span className="font-medium tabular-nums text-foreground">{formatStatusInteger(stats.challengeCount)}</span></span>
        {is2d && <span className="shrink-0 text-muted-foreground">步长 <span className="font-medium tabular-nums text-foreground">{gridStep}cm</span></span>}
      </footer>
    </div>
  );
}
