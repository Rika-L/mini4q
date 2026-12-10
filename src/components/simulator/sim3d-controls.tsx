"use client";

import { Camera, Gauge, Pause, Play, RotateCcw, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Sim3dTelemetry } from "@/sim3d/types";
import { syncRuntime } from "@/sim3d/runtime";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { SIM3D_RATES, useSim3dStore } from "@/state/sim3d-store";
import type { Sim3dCameraMode } from "@/sim3d/types";
import { cn } from "@/lib/utils";

/** 3D 模拟控制条：播放、倍速、相机模式与调校 */
export function Sim3dControls() {
  const playing = useSim3dStore((state) => state.playing);
  const time = useSim3dStore((state) => state.time);
  const rate = useSim3dStore((state) => state.rate);
  const cameraMode = useSim3dStore((state) => state.cameraMode);
  const lane = useSim3dStore((state) => state.lane);
  const setLane = useSim3dStore((state) => state.setLane);
  // 物理循环每帧写入 telemetry，用 rAF 节流轮询到 10 Hz，避免每帧重渲染整个控制条
  const [telemetry, setTelemetry] = useState<Sim3dTelemetry | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (now - last > 100) {
        last = now;
        setTelemetry(useSim3dStore.getState().telemetry);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const laps = useSim3dStore((state) => state.laps);
  const events = useSim3dStore((state) => state.events);
  const params = useSim3dStore((state) => state.params);
  const toggle = useSim3dStore((state) => state.toggle);
  const reset = useSim3dStore((state) => state.reset);
  const setRate = useSim3dStore((state) => state.setRate);
  const setCameraMode = useSim3dStore((state) => state.setCameraMode);
  const setParams = useSim3dStore((state) => state.setParams);
  const resetParams = useSim3dStore((state) => state.resetParams);
  const [showTuning, setShowTuning] = useState(false);

  // 把 React 侧的播放状态同步到运行时对象，供物理/渲染循环可靠读取
  useEffect(() => {
    syncRuntime(playing, params.engineForce / 12, rate);
  }, [playing, params.engineForce, rate]);

  const modes: Array<{ value: Sim3dCameraMode; label: string }> = [
    { value: "orbit", label: "环绕" },
    { value: "follow", label: "跟随" },
    { value: "onboard", label: "小车视角" },
  ];

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-10 w-[min(360px,calc(100%-24px))] rounded-lg border bg-card/95 p-2.5 shadow-sm backdrop-blur-sm">
      <div className="flex items-center gap-1.5">
        <Button size="icon-xs" variant={playing ? "secondary" : "default"} aria-label={playing ? "暂停" : "播放"} onClick={toggle}>
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </Button>
        <Button size="icon-xs" variant="ghost" aria-label="重置" title="重置车辆" onClick={reset}>
          <RotateCcw className="size-3.5" />
        </Button>
        <span className="tabular-nums text-xs text-muted-foreground">{time.toFixed(1)}s</span>
        <ButtonGroup className="ml-auto">
          {SIM3D_RATES.map((item) => (
            <Button key={item} size="xs" variant={rate === item ? "secondary" : "ghost"} onClick={() => setRate(item)}>
              {item}×
            </Button>
          ))}
        </ButtonGroup>
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <Gauge className="size-3.5 text-muted-foreground" />
        <span className="tabular-nums">{telemetry ? (telemetry.speed * 3.6).toFixed(1) : "0.0"} km/h</span>
        <span className="text-muted-foreground">·</span>
        <span className="tabular-nums">圈数 {laps}</span>
        <span className="text-muted-foreground">·</span>
        <span className={cn("tabular-nums", telemetry?.airborne ? "text-amber-600" : "text-muted-foreground")}>
          {telemetry?.airborne ? "腾空" : "着地"}
        </span>
        <span className="ml-auto tabular-nums text-muted-foreground" data-pos>
          {telemetry ? `${telemetry.position[0].toFixed(2)},${telemetry.position[1].toFixed(2)},${telemetry.position[2].toFixed(2)}` : "—"}
        </span>
        <span className="tabular-nums text-muted-foreground">事件 {events.length}</span>
        {events.length > 0 && (
          <span className="w-full truncate text-[10px] text-muted-foreground">
            {events.slice(-3).reverse().map((event, index) => (
              <span key={`${event.t}-${event.type}-${index}`} className="mr-2">
                {event.type === "airborne" ? "腾空" : event.type === "rollover" ? "翻车" : event.type === "collision" ? "碰撞" : event.type === "offtrack" ? "飞出" : "圈"}
                @{event.t.toFixed(1)}s
              </span>
            ))}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">车道</span>
        <ButtonGroup>
          {[0, 1, 2, 3, 4].map((index) => (
            <Button key={index} size="xs" variant={lane === index ? "secondary" : "ghost"}
              aria-pressed={lane === index} title={`第 ${index + 1} 车道`} onClick={() => setLane(index)}>
              {index + 1}
            </Button>
          ))}
        </ButtonGroup>
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <Camera className="size-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">视角</span>
        <ButtonGroup>
          {modes.map((mode) => (
            <Button
              key={mode.value}
              size="xs"
              variant={cameraMode === mode.value ? "secondary" : "ghost"}
              aria-pressed={cameraMode === mode.value}
              onClick={() => setCameraMode(mode.value)}
            >
              {mode.label}
            </Button>
          ))}
        </ButtonGroup>
        <Button size="icon-xs" variant="ghost" className="ml-auto" aria-label="调校参数" onClick={() => setShowTuning((v) => !v)}>
          <Settings2 className="size-3.5" />
        </Button>
      </div>

      {showTuning && (
        <div className="mt-2 space-y-1.5 border-t pt-2 text-xs">
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">马达力</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={5} max={120} step={5} value={params.engineForce}
              onChange={(event) => setParams({ engineForce: Number(event.target.value) })} />
            <span className="w-8 text-right tabular-nums">{params.engineForce}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">摩擦</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={0.5} max={8} step={0.1} value={params.wheelFriction}
              onChange={(event) => setParams({ wheelFriction: Number(event.target.value) })} />
            <span className="w-8 text-right tabular-nums">{params.wheelFriction.toFixed(1)}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-muted-foreground">导轮</span>
            <input className="h-1.5 min-w-0 flex-1 accent-red-600" type="range" min={0.1} max={2} step={0.05} value={params.rollerFriction}
              onChange={(event) => setParams({ rollerFriction: Number(event.target.value) })} />
            <span className="w-8 text-right tabular-nums">{params.rollerFriction.toFixed(2)}</span>
          </label>
          <button className="text-muted-foreground underline" onClick={resetParams}>恢复默认</button>
        </div>
      )}
    </div>
  );
}
