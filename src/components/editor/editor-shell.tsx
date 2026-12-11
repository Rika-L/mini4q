"use client";

import { Camera, Maximize, MousePointerClick, ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { toast } from "sonner";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import { analyzeTrack } from "@/core/geom";
import { useEditorStore } from "@/state/editor-store";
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
import { setPerfRendererId, setPerfViewMode } from "@/state/perf-store";
import { usePerfSampler } from "@/state/use-perf-sampler";

/** 3D 场景依赖 WebGL，只在浏览器端加载；与江门 Canvas 同源，不再使用旧的简化建模 */
const EditorVisualScene = dynamic(() => import("./editor-visual-scene").then((module) => module.EditorVisualScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#0f172a] text-xs text-slate-400">正在加载 3D 预览…</div>,
});

/** Canvas 预览复用江门渲染内核，按需加载以免拖慢默认 2D 视图的首屏 */
const CanvasTrackScene = dynamic(() => import("@/render3d/canvas-scene").then((module) => module.CanvasTrackScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-white text-xs text-slate-400">正在加载 Canvas 预览…</div>,
});

/**
 * 编辑器页面：紧凑工具条 + 画布 + 统计状态条。
 * 右侧编辑面板只在 2D 视图出现；3D / Canvas 预览时画布占满宽度。
 */
export function EditorShell() {
  const capture3dRef = useRef<(() => string | null) | null>(null);
  const track = useEditorStore((state) => state.track);
  const zoom = useEditorStore((state) => Math.round(state.camera.scale * 100));
  const zoomBy = useEditorStore((state) => state.zoomBy);
  const fitToView = useEditorStore((state) => state.fitToView);
  const showGrid = useEditorStore((state) => state.showGrid);
  const toggleGrid = useEditorStore((state) => state.toggleGrid);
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
  const selectedUids = useMemo(() => {
    if (!selection || selection.anchor === selection.head) return [];
    const from = Math.min(selection.anchor, selection.head);
    const to = Math.max(selection.anchor, selection.head);
    return track.pieces.slice(from, to + 1).map((piece) => piece.uid).filter((uid) => uid !== selectedUid);
  }, [selection, track.pieces, selectedUid]);
  const analysis = useMemo(() => analyzeTrack(track), [track]);
  const { save } = useTrackPersistence();
  const newTrack = useEditorStore((state) => state.newTrack);
  // 稳定回调：包装成新箭头函数会让快捷键 effect 每次渲染都重绑监听器
  const handleSaveShortcut = useCallback(() => { void save(); }, [save]);
  useEditorShortcuts({ onSave: handleSaveShortcut });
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
  const errors = issues.filter((issue) => issue.level === "error");
  const warnings = issues.filter((issue) => issue.level === "warning");

  const closureText = closure.closed
    ? `已闭合 · ${closure.loops} 环`
    : closure.loops > 1
      ? `未闭合 · ${closure.loops} 环`
      : stats.pieceCount > 1
        ? `未成环 · ${Math.round(closure.offset)}cm`
        : stats.pieceCount === 1
          ? "仅 1 个模块"
          : "空画布";

  const is2d = viewMode === "2d";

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
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden bg-background text-sm">
      <EditorHeader
        actions={{
          save: () => void save(),
          newTrack,
          saveImage: () => {
            void saveTrackImage(track, { showLabels, colorMode, rendererId })
              .then((result) => toast.success(result === "shared" ? "已打开系统分享" : "图片已保存"))
              .catch((error: unknown) => toast.error("保存图片失败", { description: error instanceof Error ? error.message : undefined }));
          },
          exportFile: () => {
            exportTrackFile(track);
            toast.success("赛道文件已导出");
          },
          importFile: (file) => {
            void importTrackFile(file)
              .then((imported) => {
                useEditorStore.getState().setTrack(imported);
                toast.success(`已导入「${imported.name}」`);
              })
              .catch((error: unknown) => toast.error("导入失败", { description: error instanceof Error ? error.message : undefined }));
          },
        }}
      />

      {/* 视图工具条：单行紧凑排布，视图专属控件只在对应视图出现 */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-2">
        <ButtonGroup>
          <Button size="xs" variant={colorMode === "family" ? "secondary" : "ghost"} aria-pressed={colorMode === "family"} title="按模块家族着色" onClick={() => setColorMode("family")}>
            家族色
          </Button>
          <Button size="xs" variant={colorMode === "height" ? "secondary" : "ghost"} aria-pressed={colorMode === "height"} title="按路面高度着色，显示右侧图例" onClick={() => setColorMode("height")}>
            高度色
          </Button>
        </ButtonGroup>

        <ButtonGroup aria-label="视图切换">
          {(["2d", "3d", "canvas"] as const).map((mode) => (
            <Button
              key={mode}
              size="xs"
              variant={viewMode === mode ? "default" : "ghost"}
              aria-pressed={viewMode === mode}
              title={mode === "2d" ? "2D 编辑" : mode === "3d" ? "3D 预览（与江门 Canvas 同源）：拖动环绕，滚轮缩放，右键平移" : "Canvas 预览：江门四驱联盟画法"}
              onClick={() => setViewMode(mode)}
            >
              {mode === "2d" ? "2D" : mode === "3d" ? "3D" : "Canvas"}
            </Button>
          ))}
        </ButtonGroup>

        <div className="flex items-center gap-1">
          <Toggle size="sm" variant="outline" pressed={showLabels} onPressedChange={toggleLabels} title="标出难点模块的名称" className="h-6 px-1.5 text-xs">
            难点
          </Toggle>
          {viewMode === "3d" && (
            <Button size="icon-xs" variant="ghost" aria-label="3D 截图" title="保存当前 3D 画面为 PNG" onClick={capture3d}>
              <Camera className="size-3.5" />
            </Button>
          )}
          {viewMode === "canvas" && (
            <Toggle
              size="sm"
              variant="outline"
              pressed={canvasFreeView}
              onPressedChange={toggleCanvasFreeView}
              title="江门四驱联盟自由视角：拖动旋转、滚轮缩放、右键或双指平移"
              className="h-6 px-1.5 text-xs"
            >
              自由视角
            </Toggle>
          )}
          {is2d ? (
            <ButtonGroup>
              <Button size="icon-xs" variant={showGrid ? "secondary" : "ghost"} aria-label={showGrid ? "隐藏网格" : "显示网格"} title={showGrid ? "隐藏网格" : "显示网格"} onClick={toggleGrid}>
                <span className={cn("block h-3.5 w-3.5 rounded-[2px] border border-current", showGrid && "bg-current opacity-30")} />
              </Button>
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
          ) : (
            <span className="hidden text-[11px] text-muted-foreground lg:inline">
              {viewMode === "3d" ? "与江门 Canvas 同源 · 拖动环绕 · 滚轮缩放 · 右键平移" : canvasFreeView ? "拖动旋转 · 滚轮缩放 · 右键平移" : "固定视角 · 自动适应窗口"}
            </span>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          {is2d ? (
            <>
              <TrackCanvas />
              <HeightLegend />
              <SelectionInfo layout={analysis.layout} />
            </>
          ) : viewMode === "3d" ? (
            <EditorVisualScene layout={analysis.layout} colorMode={colorMode} selectedUid={selectedUid} selectedUids={selectedUids} showLabels={showLabels} trackId={track.id} captureRef={capture3dRef} />
          ) : (
            <CanvasTrackScene layout={analysis.layout} selectedUid={selectedUid} showLabels={showLabels} freeView={canvasFreeView} colorMode={colorMode} rendererId={rendererId} />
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
                    从右侧零件库点击第一块模块开始搭建，也可以先放「起点」再接直道与弯道。
                  </p>
                </div>
              </div>
            </div>
          )}
          <PerfIndicator />
        </main>

        {/* 编辑面板只在 2D 视图渲染：3D / Canvas 预览时画布占满宽度 */}
        {is2d && (
          <aside style={{ width: 240, minWidth: 240, maxWidth: 240 }} className="hidden shrink-0 flex-col overflow-hidden border-l md:flex">
            <EditorToolbar />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <PiecePanel />
            </div>
          </aside>
        )}
      </div>

      {/* 手机端：工具栏 + 模块快捷栏。手机没有键盘和右键，必须提供编辑操作按钮 */}
      {is2d && (
        <div className="shrink-0 border-t md:hidden">
          <EditorToolbar />
          <QuickBar />
        </div>
      )}

      {/* 统计状态条：单行紧凑显示，错误与警告以图标提示 */}
      <footer className="flex h-7 shrink-0 items-center gap-x-4 gap-y-0 overflow-x-auto border-t px-3 text-[11px] whitespace-nowrap">
        <span
          className={cn(
            "shrink-0 font-medium",
            closure.closed ? "text-green-600" : errors.length ? "text-red-600" : "text-amber-600",
          )}
          title={errors[0]?.message ?? warnings[0]?.message ?? closureText}
        >
          {closureText}
          {errors.length > 0 && ` · ${errors.length} 错误`}
          {errors.length === 0 && warnings.length > 0 && ` · ${warnings.length} 警告`}
        </span>
        <span className="shrink-0 text-muted-foreground">
          模块 <span className="font-medium tabular-nums text-foreground">{stats.pieceCount}</span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          长 <span className="font-medium tabular-nums text-foreground">{stats.totalLength.toFixed(2)}m</span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          场地 <span className="font-medium tabular-nums text-foreground">{(stats.footprint.w / 100).toFixed(1)}×{(stats.footprint.h / 100).toFixed(1)}m</span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          高 <span className="font-medium tabular-nums text-foreground">{stats.maxHeight}mm</span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          难点 <span className="font-medium tabular-nums text-foreground">{stats.challengeCount}</span>
        </span>
      </footer>
    </div>
  );
}
