"use client";

import { Camera, Gauge, Pause, Play, RotateCcw, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { cn } from "@/lib/utils";
import { copyText } from "@/lib/copy-text";
import { downloadBlob } from "@/lib/download-data-url";
import { FREE_BODY_SIM_RATES, useFreeBodySimStore, type SpeedMarker } from "@/state/sim-freebody-store";
import { PHYSICS_PARAM_UI_RANGES, type SimCameraMode } from "@/sim3d/freebody-types";
import { isParamsModified, modifiedParamKeys, parsePhysicsParams } from "@/sim3d/physics-params-io";
import { cycleCameraMode, cyclePlaybackRate, resolveSimulatorAction } from "./simulator-shortcuts";
import { speedCsvFileName, speedHistoryCsv } from "./speed-export";
import { formatAverageSpeed, formatMetric, MIN_SPARKLINE_SAMPLES, peakSpeed, sparklinePath, sparklinePoint, sparklineScale, sparklineSummary, windowAverage } from "./speed-sparkline";

const EVENT_LABEL: Record<string, string> = {
  wall: "蹭墙", airborne: "腾空", landing: "落地", offtrack: "飞出",
};

const CAMERA_MODES: Array<{ value: SimCameraMode; label: string }> = [
  { value: "orbit", label: "环绕" },
  { value: "follow", label: "跟随" },
  { value: "onboard", label: "小车视角" },
];

const MARKER_COLORS: Partial<Record<SpeedMarker["type"], string>> = {
  wall: "#2563eb",
  offtrack: "#dc2626",
  airborne: "#d97706",
  landing: "#059669",
};

const MARKER_LEGEND: Array<{ type: keyof typeof MARKER_COLORS; label: string }> = [
  { type: "wall", label: "蹭墙" },
  { type: "offtrack", label: "飞出" },
  { type: "airborne", label: "腾空" },
  { type: "landing", label: "落地" },
];

function SpeedSparkline({ samples, markers }: { samples: number[]; markers: SpeedMarker[] }) {
  const width = 320;
  const height = 32;
  if (samples.length < MIN_SPARKLINE_SAMPLES) {
    return <div className="mt-1.5 h-8 rounded bg-secondary/40" role="img" aria-label="速度曲线采样中" />;
  }
  const { max, step, maxIndex } = sparklineScale(samples, width);
  const path = sparklinePath(samples, width, height, { max, step });
  return (
    <svg className="mt-1.5 h-8 w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
      role="img" aria-label={sparklineSummary(samples)}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} className="text-red-600" vectorEffect="non-scaling-stroke" />
      {markers.map((marker, index) => {
        if (!Number.isInteger(marker.index) || marker.index < 0 || marker.index > maxIndex) return null;
        const color = MARKER_COLORS[marker.type];
        if (!color) return null;
        const value = samples[marker.index]!;
        const { x, y } = sparklinePoint(marker.index, value, height, max, step);
        return <circle key={`${marker.index}-${marker.type}-${index}`} cx={x} cy={y} r={2} fill={color} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
  );
}

export function FreeBodyControls({ trackName = "111 · 基线刷新测试" }: { trackName?: string } = {}) {
  const playing = useFreeBodySimStore((state) => state.playing);
  const braking = useFreeBodySimStore((state) => state.braking);
  const time = useFreeBodySimStore((state) => state.time);
  const rate = useFreeBodySimStore((state) => state.rate);
  const cameraMode = useFreeBodySimStore((state) => state.cameraMode);
  const lane = useFreeBodySimStore((state) => state.lane);
  const telemetry = useFreeBodySimStore((state) => state.telemetry);
  const speedHistory = useFreeBodySimStore((state) => state.speedHistory);
  const speedMarkers = useFreeBodySimStore((state) => state.speedMarkers);
  const sessionPeak = useFreeBodySimStore((state) => state.peakSpeed);
  const eventCounts = useFreeBodySimStore((state) => state.eventCounts);
  const events = useFreeBodySimStore((state) => state.events);
  const params = useFreeBodySimStore((state) => state.params);
  const toggle = useFreeBodySimStore((state) => state.toggle);
  const setBraking = useFreeBodySimStore((state) => state.setBraking);
  const reset = useFreeBodySimStore((state) => state.reset);
  const clearStats = useFreeBodySimStore((state) => state.clearStats);
  const setRate = useFreeBodySimStore((state) => state.setRate);
  const setCameraMode = useFreeBodySimStore((state) => state.setCameraMode);
  const setLane = useFreeBodySimStore((state) => state.setLane);
  const setParams = useFreeBodySimStore((state) => state.setParams);
  const resetParams = useFreeBodySimStore((state) => state.resetParams);
  const [showTuning, setShowTuning] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const modifiedKeys = modifiedParamKeys(params);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inTextField = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const action = resolveSimulatorAction(event.key, "keydown", event.repeat, inTextField, {
        ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey, shift: event.shiftKey,
      });
      if (!action) return;
      event.preventDefault();
      const state = useFreeBodySimStore.getState();
      if (action === "toggle") state.setPlaying(!state.playing);
      else if (action === "reset") state.reset();
      else if (action === "clearStats") state.clearStats();
      else if (action === "cycleCamera") state.setCameraMode(cycleCameraMode(state.cameraMode));
      else if (action === "cycleRate") state.setRate(cyclePlaybackRate(state.rate));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const copyParams = async () => {
    if (!(await copyText(JSON.stringify(params, null, 2)))) return;
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1500);
  };

  const pasteParams = async () => {
    if (!navigator.clipboard?.readText) {
      toast.error("当前环境不支持读取剪贴板");
      return;
    }
    try {
      const patch = parsePhysicsParams(await navigator.clipboard.readText());
      if (Object.keys(patch).length === 0) {
        toast.error("剪贴板里没有可用的调参");
        return;
      }
      setParams(patch);
      toast.success("已粘贴调参");
    } catch {
      toast.error("读取剪贴板失败，请检查权限");
    }
  };

  const exportSpeed = () => {
    if (speedHistory.length === 0) {
      toast.error("当前没有速度采样可导出");
      return;
    }
    const csv = speedHistoryCsv(speedHistory, speedMarkers);
    downloadBlob(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), speedCsvFileName(trackName));
    toast.success("已导出速度曲线");
  };

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-10 w-[min(360px,calc(100%-24px))] rounded-lg border bg-card/95 p-2.5 shadow-sm backdrop-blur-sm max-sm:max-h-[calc(100dvh-7rem)] max-sm:overflow-y-auto">
      <div className="flex items-center gap-1.5">
        <Button size="icon-sm" className="max-sm:size-8" variant={playing ? "secondary" : "default"} aria-label={playing ? "暂停" : "播放"} onClick={toggle}>
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </Button>
        <Button size="icon-sm" className="max-sm:size-8" variant="ghost" aria-label="重置" title="重置车辆" onClick={reset}>
          <RotateCcw className="size-3.5" />
        </Button>
        <Button size="xs" variant="ghost" aria-label="清除统计" title="清除峰值与事件统计（不复位车辆）" onClick={clearStats}>
          清统计
        </Button>
        <Button size="icon-xs" variant={braking ? "secondary" : "ghost"} aria-label="刹车" title="刹车"
          onPointerDown={() => setBraking(true)}
          onPointerUp={() => setBraking(false)}
          onPointerCancel={() => setBraking(false)}
          onPointerLeave={() => setBraking(false)}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") setBraking(true);
          }}
          onKeyUp={(event) => {
            if (event.key === " " || event.key === "Enter") setBraking(false);
          }}
          onBlur={() => setBraking(false)}>
          ■
        </Button>
        <span className="tabular-nums text-xs text-muted-foreground">{formatMetric(time, 1, "0.0")}s</span>
        <ButtonGroup className="ml-auto">
          {FREE_BODY_SIM_RATES.map((item) => (
            <Button key={item} size="xs" variant={rate === item ? "secondary" : "ghost"} onClick={() => setRate(item)}>
              {item}×
            </Button>
          ))}
        </ButtonGroup>
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <Gauge className="size-3.5 text-muted-foreground" />
        <span className="tabular-nums">{telemetry ? formatMetric(telemetry.speed * 3.6, 1, "0.0") : "0.0"} km/h</span>
        <span className="tabular-nums text-muted-foreground" data-distance>
          {telemetry ? `${formatMetric(telemetry.distance, 1, "0.0")} m` : "0.0 m"}
        </span>
        <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 tabular-nums" data-lane-index>
          {telemetry?.laneIndex === null || telemetry?.laneIndex === undefined ? "道次 —" : `第 ${telemetry.laneIndex + 1} 道`}
        </span>
        <span className="text-muted-foreground">·</span>
        <span className={cn("tabular-nums", telemetry?.grounded === false ? "text-amber-600" : "text-muted-foreground")}>
          {telemetry?.grounded === false ? "腾空" : "着地"}
        </span>
        {telemetry?.braking && <span className="text-red-600">刹车</span>}
        {telemetry?.slipping && <span className="text-amber-600">打滑</span>}
        <span className="ml-auto tabular-nums text-muted-foreground" data-pos>
          {telemetry ? `${formatMetric(telemetry.position[0], 2)},${formatMetric(telemetry.position[1], 2)},${formatMetric(telemetry.position[2], 2)}` : "—"}
        </span>
      </div>
      <SpeedSparkline samples={speedHistory} markers={speedMarkers} />
      {eventCounts.wall + eventCounts.airborne + eventCounts.landing + eventCounts.offtrack > 0 && (
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-[10px] tabular-nums text-muted-foreground" aria-label="本次事件统计">
          {MARKER_LEGEND.map((item) => (
            <span key={item.type}>{EVENT_LABEL[item.type]} {eventCounts[item.type]}</span>
          ))}
        </div>
      )}
      {speedHistory.length > 0 && (
        <div className="mt-0.5 flex items-center justify-end gap-3 text-[10px] tabular-nums text-muted-foreground">
          <button className="mr-auto text-muted-foreground underline" aria-label="导出速度曲线采样为 CSV" onClick={exportSpeed}>
            导出曲线
          </button>
          <span>均速 {formatAverageSpeed(telemetry?.distance ?? 0, time)} km/h</span>
          <span>窗口均速 {formatMetric(windowAverage(speedHistory), 1)} km/h</span>
          <span>窗口峰值 {formatMetric(peakSpeed(speedHistory), 1)} km/h</span>
          <span>本次峰值 {formatMetric(sessionPeak, 1)} km/h</span>
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground" aria-label="速度曲线事件图例">
        {MARKER_LEGEND.map((item) => (
          <span key={item.type} className="inline-flex items-center gap-1">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: MARKER_COLORS[item.type] }} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">起点车道</span>
        <ButtonGroup>
          {[0, 1, 2, 3, 4].map((index) => (
            <Button key={index} size="xs" variant={lane === index ? "secondary" : "ghost"}
              aria-pressed={lane === index} aria-label={`第 ${index + 1} 车道`} title={`第 ${index + 1} 车道`} onClick={() => setLane(index)}>
              {index + 1}
            </Button>
          ))}
        </ButtonGroup>
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <Camera className="size-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">视角</span>
        <ButtonGroup>
          {CAMERA_MODES.map((mode) => (
            <Button key={mode.value} size="xs" variant={cameraMode === mode.value ? "secondary" : "ghost"}
              aria-pressed={cameraMode === mode.value} onClick={() => setCameraMode(mode.value)}>
              {mode.label}
            </Button>
          ))}
        </ButtonGroup>
        <Button size="icon-xs" variant="ghost" className="ml-auto" aria-label="调校参数" onClick={() => setShowTuning((value) => !value)}>
          <Settings2 className="size-3.5" />
        </Button>
        {isParamsModified(params) && <span className="rounded bg-amber-100 px-1 text-[9px] text-amber-700" title="调参已偏离默认值">已调校</span>}
      </div>

      {showTuning && (
        <div className="mt-2 space-y-1.5 border-t pt-2 text-xs">
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">最高车速</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.maxSpeed![0]} max={PHYSICS_PARAM_UI_RANGES.maxSpeed![1]} step={0.1} value={params.maxSpeed}
              aria-label="最高车速" onChange={(event) => setParams({ maxSpeed: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("maxSpeed") && "font-semibold text-amber-700")}>{params.maxSpeed.toFixed(1)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">马达力</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.engineForce![0]} max={PHYSICS_PARAM_UI_RANGES.engineForce![1]} step={0.02} value={params.engineForce}
              aria-label="电机力"
              onChange={(event) => setParams({ engineForce: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("engineForce") && "font-semibold text-amber-700")}>{params.engineForce.toFixed(2)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">轮胎抓地</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.wheelGrip![0]} max={PHYSICS_PARAM_UI_RANGES.wheelGrip![1]} step={0.5} value={params.wheelGrip}
              aria-label="轮胎抓地"
              onChange={(event) => setParams({ wheelGrip: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("wheelGrip") && "font-semibold text-amber-700")}>{params.wheelGrip.toFixed(1)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">横向极限</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.lateralGripMu![0]} max={PHYSICS_PARAM_UI_RANGES.lateralGripMu![1]} step={0.05} value={params.lateralGripMu}
              aria-label="横向极限"
              onChange={(event) => setParams({ lateralGripMu: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("lateralGripMu") && "font-semibold text-amber-700")}>{params.lateralGripMu.toFixed(2)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">摩擦圈强度</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.frictionCircleStrength![0]} max={PHYSICS_PARAM_UI_RANGES.frictionCircleStrength![1]} step={0.05} value={params.frictionCircleStrength}
              aria-label="摩擦圈强度"
              onChange={(event) => setParams({ frictionCircleStrength: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("frictionCircleStrength") && "font-semibold text-amber-700")}>{params.frictionCircleStrength.toFixed(2)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">导轮助力</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.wallAssist![0]} max={PHYSICS_PARAM_UI_RANGES.wallAssist![1]} step={0.1} value={params.wallAssist}
              aria-label="导轮助力"
              onChange={(event) => setParams({ wallAssist: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("wallAssist") && "font-semibold text-amber-700")}>{params.wallAssist.toFixed(1)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">墙面摩擦</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.wallFriction![0]} max={PHYSICS_PARAM_UI_RANGES.wallFriction![1]} step={0.002} value={params.wallFriction}
              aria-label="墙面摩擦"
              onChange={(event) => setParams({ wallFriction: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("wallFriction") && "font-semibold text-amber-700")}>{params.wallFriction.toFixed(3)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">制动力</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={PHYSICS_PARAM_UI_RANGES.brakeForce![0]} max={PHYSICS_PARAM_UI_RANGES.brakeForce![1]} step={0.1} value={params.brakeForce}
              aria-label="制动力"
              onChange={(event) => setParams({ brakeForce: Number(event.target.value) })} />
            <span className={cn("w-8 text-right tabular-nums", modifiedKeys.includes("brakeForce") && "font-semibold text-amber-700")}>{params.brakeForce.toFixed(1)}</span>
          </label>
          <div className="flex items-center gap-3 pt-0.5">
            <button className="text-muted-foreground underline" aria-label={copied ? "参数已复制到剪贴板" : "复制当前调参到剪贴板"} onClick={copyParams}>
              {copied ? "已复制" : "复制调参"}
            </button>
            <button className="text-muted-foreground underline" aria-label="从剪贴板粘贴调参" onClick={pasteParams}>粘贴调参</button>
            <button className="text-muted-foreground underline" onClick={resetParams}>恢复默认</button>
          </div>
        </div>
      )}

      {events.length > 0 && (
        <div className="mt-2 truncate text-[10px] text-muted-foreground">
          {(() => {
            const items: ReactNode[] = [];
            for (let reversedIndex = 0; reversedIndex < Math.min(3, events.length); reversedIndex++) {
              const event = events[events.length - 1 - reversedIndex]!;
              items.push(
                <span key={`${event.t}-${event.type}-${reversedIndex}`} className="mr-2">
                  {EVENT_LABEL[event.type] ?? event.type}@{event.t.toFixed(1)}s
                </span>,
              );
            }
            return items;
          })()}
        </div>
      )}
      <p className="mt-1.5 text-[10px] text-muted-foreground max-sm:hidden">快捷键：P 播放/暂停 · R 重置 · C 清统计 · V 切换视角 · S 切换倍率</p>
    </div>
  );
}
