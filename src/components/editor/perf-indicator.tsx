"use client";

import { useState } from "react";
import { Activity, ChevronDown, ChevronUp } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "@/lib/utils";
import { usePerfStore } from "@/state/perf-store";
import { safeToFixedDigits } from "@/components/simulator/sample-format";

const VIEW_LABEL: Record<string, string> = { "2d": "2D", "3d": "3D", canvas: "Canvas" };
const RENDERER_LABEL: Record<string, string> = { jiangmen: "江门四驱联盟" };
const MAX_PERF_VALUE = 1e15;

/** 指标可能来自被损坏的性能状态；非有限值按 0、极大有限值钳到定点可靠范围，避免 NaN/科学计数法。 */
function finitePerfValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_PERF_VALUE, Math.max(0, value));
}

export function formatPerfMs(value: number, digits: number): string {
  // 位数均来自本文件常量，但保留防御：损坏的位数传给 toFixed 会抛 RangeError 中断整块面板。
  return finitePerfValue(value).toFixed(safeToFixedDigits(digits));
}

function formatPerfCount(value: number): string {
  return Math.round(finitePerfValue(value)).toLocaleString();
}

/** 标识可能来自持久化状态；原型链上的 toString/constructor 不能当成已登记标签。 */
function labelOf(labels: Record<string, string>, id: string): string {
  return Object.prototype.hasOwnProperty.call(labels, id) ? labels[id]! : id;
}

/** 帧率健康度：50fps 以上为绿色，30fps 以上为黄色，低于 30fps 为红色 */
function fpsColor(fps: number) {
  const safeFps = finitePerfValue(fps);
  if (safeFps >= 50) return "text-green-600";
  if (safeFps >= 30) return "text-amber-600";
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

  const safeFps = finitePerfValue(fps);
  const safePrepareMs = finitePerfValue(prepareMs);
  const safeDrawMs = finitePerfValue(drawMs);
  const safeAvgDrawMs = finitePerfValue(avgDrawMs);
  const safeP95DrawMs = finitePerfValue(p95DrawMs);
  const safeFaces = finitePerfValue(faces);
  const safeDrawCount = finitePerfValue(drawCount);
  const fpsText = safeFps > 0 ? safeFps.toFixed(0) : "--";
  const stalled = finitePerfValue(p95FrameMs) > 33;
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
              {formatPerfMs(avgFrameMs, 1)} / {formatPerfMs(p95FrameMs, 1)} ms
            </span>
            <span>场景构建</span>
            <span className="text-right text-foreground">{metricsMatch && safePrepareMs > 0 ? `${formatPerfMs(prepareMs, 1)} ms` : "--"}</span>
            <span>绘制 本帧</span>
            <span className="text-right text-foreground">{metricsMatch && safeDrawMs > 0 ? `${formatPerfMs(drawMs, 1)} ms` : "--"}</span>
            <span>绘制 均值/P95</span>
            <span className="text-right text-foreground">
              {metricsMatch && safeAvgDrawMs > 0 ? `${formatPerfMs(avgDrawMs, 1)} / ${formatPerfMs(p95DrawMs, 1)} ms` : "--"}
            </span>
            <span>面数</span>
            <span className="text-right text-foreground">{metricsMatch && safeFaces > 0 ? formatPerfCount(faces) : "--"}</span>
            <span>累计重绘</span>
            <span className="text-right text-foreground">{formatPerfCount(drawCount)}</span>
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
          <span>构建 {metricsMatch && safePrepareMs > 0 ? `${formatPerfMs(prepareMs, 0)}ms` : "--"}</span>
          <span className="text-border">|</span>
          <span>{metricsMatch && safeFaces > 0 ? `${(safeFaces / 1000).toFixed(1)}k` : "--"} 面</span>
          <ChevronDown className="size-3" />
        </button>
      )}
    </div>
  );
}
