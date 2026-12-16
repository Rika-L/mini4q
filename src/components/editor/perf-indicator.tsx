"use client";

import { useState } from "react";
import { Activity, ChevronDown, ChevronUp } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "@/lib/utils";
import { usePerfStore } from "@/state/perf-store";

const VIEW_LABEL: Record<string, string> = { "2d": "2D", "3d": "3D", canvas: "Canvas" };
const RENDERER_LABEL: Record<string, string> = { jiangmen: "江门四驱联盟" };

/** 标识可能来自持久化状态；原型链上的 toString/constructor 不能当成已登记标签。 */
function labelOf(labels: Record<string, string>, id: string): string {
  return Object.prototype.hasOwnProperty.call(labels, id) ? labels[id]! : id;
}

/** 帧率健康度：50fps 以上为绿色，30fps 以上为黄色，低于 30fps 为红色 */
function fpsColor(fps: number) {
  if (fps >= 50) return "text-green-600";
  if (fps >= 30) return "text-amber-600";
  return "text-red-600";
}

/**
 * 全局性能监视器：收起时是紧凑指标条，展开后显示完整指标。
 * 挂载在编辑器根层级，2D / 3D / Canvas 视图下均可见。
 * 帧率为全局 rAF 采样口径，绘制耗时由各视图渲染器上报。
 */
export function PerfIndicator() {
  const [expanded, setExpanded] = useState(false);
  const {
    fps,
    avgFrameMs,
    p95FrameMs,
    prepareMs,
    drawMs,
    avgDrawMs,
    p95DrawMs,
    drawCount,
    faces,
    viewMode,
    metricsViewMode,
    rendererId,
  } = usePerfStore(
    useShallow((state) => ({
      fps: state.fps,
      avgFrameMs: state.avgFrameMs,
      p95FrameMs: state.p95FrameMs,
      prepareMs: state.prepareMs,
      drawMs: state.drawMs,
      avgDrawMs: state.avgDrawMs,
      p95DrawMs: state.p95DrawMs,
      drawCount: state.drawCount,
      faces: state.faces,
      viewMode: state.viewMode,
      metricsViewMode: state.metricsViewMode,
      rendererId: state.rendererId,
    })),
  );

  const fpsText = fps > 0 ? fps.toFixed(0) : "--";
  const stalled = p95FrameMs > 33;
  // 构建/绘制/面数来自特定视图，跨视图显示会误导；帧率是全局口径始终显示
  const metricsMatch = metricsViewMode === viewMode;

  return (
    <div
      className={cn(
        "absolute left-2 top-2 z-20 rounded-md border border-border bg-background shadow-md",
        "font-mono text-[10px] leading-relaxed text-muted-foreground",
      )}
      data-testid="perf-indicator"
    >
      {expanded ? (
        <div className="w-[210px] px-2 py-1.5">
          <button
            type="button"
            className="mb-1 flex w-full items-center gap-1 font-sans font-medium text-foreground"
            onClick={() => setExpanded(false)}
            aria-label="收起性能监视器"
          >
            <Activity className={cn("size-3", fpsColor(fps))} />
            渲染性能
            <span className="ml-auto flex items-center gap-1 font-mono text-[9px] font-normal">
              <span className="rounded bg-muted px-1">{labelOf(VIEW_LABEL, viewMode)}</span>
              <span className="rounded bg-muted px-1">{labelOf(RENDERER_LABEL, rendererId)}</span>
              <ChevronUp className="size-3" />
            </span>
          </button>
          <div className="grid grid-cols-[auto_auto] gap-x-2 tabular-nums">
            <span>帧率</span>
            <span className={cn("text-right", fpsColor(fps))}>{fpsText} fps</span>
            <span>帧间隔 均值/P95</span>
            <span className={cn("text-right", stalled ? "text-amber-600" : "text-foreground")}>
              {avgFrameMs.toFixed(1)} / {p95FrameMs.toFixed(1)} ms
            </span>
            <span>场景构建</span>
            <span className="text-right text-foreground">{metricsMatch && prepareMs > 0 ? `${prepareMs.toFixed(1)} ms` : "--"}</span>
            <span>绘制 本帧</span>
            <span className="text-right text-foreground">{metricsMatch && drawMs > 0 ? `${drawMs.toFixed(1)} ms` : "--"}</span>
            <span>绘制 均值/P95</span>
            <span className="text-right text-foreground">
              {metricsMatch && avgDrawMs > 0 ? `${avgDrawMs.toFixed(1)} / ${p95DrawMs.toFixed(1)} ms` : "--"}
            </span>
            <span>面数</span>
            <span className="text-right text-foreground">{metricsMatch && faces > 0 ? faces.toLocaleString() : "--"}</span>
            <span>累计重绘</span>
            <span className="text-right text-foreground">{drawCount.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex items-center gap-1.5 px-2 py-1 tabular-nums"
          onClick={() => setExpanded(true)}
          aria-label="展开性能监视器"
        >
          <Activity className={cn("size-3", fpsColor(fps))} />
          <span className={cn("font-sans font-medium", fpsColor(fps))}>{fpsText} fps</span>
          <span className="text-border">|</span>
          <span>构建 {metricsMatch && prepareMs > 0 ? `${prepareMs.toFixed(0)}ms` : "--"}</span>
          <span className="text-border">|</span>
          <span>{metricsMatch && faces > 0 ? `${(faces / 1000).toFixed(1)}k` : "--"} 面</span>
          <ChevronDown className="size-3" />
        </button>
      )}
    </div>
  );
}
