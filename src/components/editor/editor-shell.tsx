"use client";

import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import { analyzeTrack } from "@/core/geom";
import { useEditorStore } from "@/state/editor-store";
import { CanvasTrackScene } from "@/render3d/canvas-scene";
import { EditorToolbar } from "./editor-toolbar";
import { HeightLegend } from "./height-legend";
import { SelectionInfo } from "./selection-info";
import { EditorHeader } from "./editor-header";
import { useTrackPersistence, exportTrackFile, importTrackFile } from "./use-track-persistence";
import { saveTrackImage } from "./save-image";
import { PiecePanel, QuickBar } from "./piece-library";
import { TrackCanvas } from "./track-canvas";
import { PerfIndicator } from "./perf-indicator";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import { setPerfRendererId, setPerfViewMode } from "@/state/perf-store";
import { usePerfSampler } from "@/state/use-perf-sampler";

/** 3D 场景依赖 WebGL，只在浏览器端加载 */
const TrackScene = dynamic(() => import("@/render3d/track-scene").then((module) => module.TrackScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#0f172a] text-sm text-slate-400">正在加载 3D 预览…</div>,
});

/** 编辑器页面：顶部视图栏、画布、编辑工具栏与模块库、底部统计栏。
 * 桌面端模块库固定在右侧；手机端是快捷栏加「更多」抽屉。
 */
export function EditorShell() {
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
  const setRendererId = useEditorStore((state) => state.setRendererId);
  const hydrateRendererId = useEditorStore((state) => state.hydrateRendererId);
  const viewMode = useEditorStore((state) => state.viewMode);
  const setViewMode = useEditorStore((state) => state.setViewMode);
  const canvasFreeView = useEditorStore((state) => state.canvasFreeView);
  const toggleCanvasFreeView = useEditorStore((state) => state.toggleCanvasFreeView);
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const analysis = useMemo(() => analyzeTrack(track), [track]);
  const { save } = useTrackPersistence();
  const newTrack = useEditorStore((state) => state.newTrack);
  useEditorShortcuts({ onSave: () => void save() });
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
  const errors = analysis.issues.filter((issue) => issue.level === "error");
  const warnings = analysis.issues.filter((issue) => issue.level === "warning");

  const closureText = closure.closed
    ? `已闭合 · ${closure.loops} 个环`
    : closure.loops > 1
      ? `未闭合 · ${closure.loops} 个环`
      : stats.pieceCount > 1
        ? `未成环 · 相距 ${Math.round(closure.offset)} cm`
        : "只有起点";

  const statsItems = [
    { label: "模块", value: `${stats.pieceCount}` },
    { label: "总长度", value: `${stats.totalLength.toFixed(2)} m` },
    { label: "场地", value: `${(stats.footprint.w / 100).toFixed(2)} × ${(stats.footprint.h / 100).toFixed(2)} m` },
    { label: "最高点", value: `${stats.maxHeight} mm` },
    { label: "难点", value: `${stats.challengeCount}` },
  ];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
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

      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex items-center gap-1">
          <Button size="xs" variant={colorMode === "family" ? "secondary" : "ghost"} aria-pressed={colorMode === "family"} title="按模块家族着色" onClick={() => setColorMode("family")}>
            家族色
          </Button>
          <Button size="xs" variant={colorMode === "height" ? "secondary" : "ghost"} aria-pressed={colorMode === "height"} title="按路面高度着色（默认），右侧显示图例" onClick={() => setColorMode("height")}>
            高度色
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          <Button size="xs" variant={rendererId === "kunlun" ? "secondary" : "ghost"} aria-pressed={rendererId === "kunlun"} title="使用昆仑原版渲染器（默认）" onClick={() => setRendererId("kunlun")}>
            昆仑引擎
          </Button>
          <Button size="xs" variant={rendererId === "native" ? "secondary" : "ghost"} aria-pressed={rendererId === "native"} title="使用昆仑原始逻辑的 TypeScript 移植版" onClick={() => setRendererId("native")}>
            TS 移植版
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          <Button size="sm" variant={viewMode === "2d" ? "default" : "outline"} aria-pressed={viewMode === "2d"} onClick={() => setViewMode("2d")}>
            2D
          </Button>
          <Button size="sm" variant={viewMode === "3d" ? "default" : "outline"} aria-pressed={viewMode === "3d"} title="3D 预览（three.js）：拖动 360° 环绕，滚轮缩放，右键平移" onClick={() => setViewMode("3d")}>
            3D
          </Button>
          <Button size="sm" variant={viewMode === "canvas" ? "default" : "outline"} aria-pressed={viewMode === "canvas"} title="Canvas 预览：昆仑四驱平面画法，默认固定视角，可切换自由视角" onClick={() => setViewMode("canvas")}>
            Canvas
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Toggle size="sm" variant="outline" pressed={showLabels} onPressedChange={toggleLabels} title="标出难点模块的名称">
            难点说明
          </Toggle>
          {viewMode === "canvas" && (
            <Toggle
              size="sm"
              variant="outline"
              pressed={canvasFreeView}
              onPressedChange={toggleCanvasFreeView}
              title="昆仑画法自由视角：拖动旋转、滚轮缩放、右键或双指平移"
            >
              自由视角
            </Toggle>
          )}
          {viewMode === "2d" ? (
            <>
              <Button
                size="icon"
                variant="ghost"
                aria-label={showGrid ? "隐藏网格" : "显示网格"}
                title={showGrid ? "隐藏网格" : "显示网格"}
                onClick={toggleGrid}
              >
                <span
                  className={cn("block h-4 w-4 rounded-sm border border-current", showGrid ? "bg-current opacity-30" : "")}
                />
              </Button>
              <div className="flex items-center">
                <Button size="icon" variant="ghost" aria-label="缩小" onClick={() => zoomBy(1 / 1.25)}>
                  <ZoomOut />
                </Button>
                <span className="w-12 text-center text-sm tabular-nums text-muted-foreground">{zoom}%</span>
                <Button size="icon" variant="ghost" aria-label="放大" onClick={() => zoomBy(1.25)}>
                  <ZoomIn />
                </Button>
              </div>
              <Button size="icon" variant="ghost" aria-label="适应窗口" title="适应窗口" onClick={fitToView}>
                <Maximize />
              </Button>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">
              {viewMode === "3d"
                ? "拖动环绕 · 滚轮缩放 · 右键平移"
                : canvasFreeView
                  ? "拖动旋转 · 滚轮缩放 · 右键/双指平移"
                  : "固定视角 · 自动显示整条赛道"}
            </span>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-0 flex-1">
          {viewMode === "2d" ? (
            <>
              <TrackCanvas />
              <HeightLegend />
              <SelectionInfo layout={analysis.layout} />
            </>
          ) : viewMode === "3d" ? (
            <TrackScene layout={analysis.layout} colorMode={colorMode} selectedUid={selectedUid} showLabels={showLabels} />
          ) : (
            <CanvasTrackScene layout={analysis.layout} selectedUid={selectedUid} showLabels={showLabels} freeView={canvasFreeView} colorMode={colorMode} rendererId={rendererId} />
          )}
          <PerfIndicator />
        </main>
        <aside className="flex shrink-0 flex-col border-t md:w-72 md:border-t-0 md:border-l">
          <div className="md:hidden">
            <QuickBar />
          </div>
          <EditorToolbar />
          <div className="hidden min-h-0 flex-1 md:flex md:flex-col">
            <PiecePanel />
          </div>
        </aside>
      </div>

      <footer className="px-4 py-2">
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <div className="flex items-baseline gap-1.5">
            <dt className="sr-only">状态</dt>
            <dd
              className={cn(
                "text-sm font-medium",
                closure.closed ? "text-green-600" : errors.length ? "text-red-600" : "text-amber-600",
              )}
            >
              {closureText}
            </dd>
          </div>
          {statsItems.map((item) => (
            <div key={item.label} className="flex items-baseline gap-1.5">
              <dt className="text-xs text-muted-foreground">{item.label}</dt>
              <dd className="text-sm font-medium tabular-nums">{item.value}</dd>
            </div>
          ))}
        </dl>
        {errors[0] && (
          <p className="mt-1 text-xs text-red-600">
            {errors[0].message}
            {errors.length > 1 && `（另有 ${errors.length - 1} 个错误）`}
          </p>
        )}
        {warnings[0] && warnings[0] !== errors[0] && <p className="mt-1 text-xs text-amber-600">{warnings[0].message}</p>}
      </footer>
    </div>
  );
}
