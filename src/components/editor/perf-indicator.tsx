"use client";

import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePerfStore } from "@/state/perf-store";

/**
 * 渲染性能指示器：显示场景构建耗时、最近一帧绘制耗时、60 帧均值与 P95、实测帧率与面数。
 * 数据由 CanvasTrackScene 采样并写入独立 store，本组件只在有采样后显示。
 */
export function PerfIndicator({ visible }: { visible: boolean }) {
  const active = usePerfStore((state) => state.active);
  const prepareMs = usePerfStore((state) => state.prepareMs);
  const drawMs = usePerfStore((state) => state.drawMs);
  const avgDrawMs = usePerfStore((state) => state.avgDrawMs);
  const p95DrawMs = usePerfStore((state) => state.p95DrawMs);
  const fps = usePerfStore((state) => state.fps);
  const faces = usePerfStore((state) => state.faces);
  const rendererId = usePerfStore((state) => state.rendererId);

  if (!visible || !active) return null;

  const healthy = avgDrawMs === 0 || avgDrawMs < 16.7;

  return (
    <div
      className={cn(
        "pointer-events-none absolute right-2 top-2 z-10 rounded-md border border-border/70 bg-background/85 px-2 py-1.5",
        "font-mono text-[10px] leading-relaxed text-muted-foreground shadow-sm backdrop-blur-sm",
      )}
      aria-label="渲染性能指示器"
      data-testid="perf-indicator"
    >
      <div className="mb-0.5 flex items-center gap-1 font-sans font-medium text-foreground">
        <Activity className={cn("size-3", healthy ? "text-green-600" : "text-amber-600")} />
        渲染性能
        <span className="ml-1 rounded bg-muted px-1 font-mono text-[9px]">{rendererId === "native" ? "TS 移植版" : "昆仑引擎"}</span>
      </div>
      <div className="grid grid-cols-[auto_auto] gap-x-2 tabular-nums">
        <span>构建</span>
        <span className="text-right text-foreground">{prepareMs.toFixed(1)} ms</span>
        <span>本帧</span>
        <span className={cn("text-right", healthy ? "text-foreground" : "text-amber-600")}>{drawMs.toFixed(1)} ms</span>
        <span>均值 / P95</span>
        <span className="text-right text-foreground">
          {avgDrawMs.toFixed(1)} / {p95DrawMs.toFixed(1)} ms
        </span>
        <span>帧率</span>
        <span className="text-right text-foreground">{fps.toFixed(0)} fps</span>
        <span>面数</span>
        <span className="text-right text-foreground">{faces.toLocaleString()}</span>
      </div>
    </div>
  );
}
