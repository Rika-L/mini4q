"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { trackSchema } from "@/core/model/schema";
import track1111 from "@/sim3d/fixtures/track-1111.json";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { buildVisualScene } from "@/jiangmen/adapter";
import { Sim3dControls } from "@/components/simulator/sim3d-controls";
import { useSim3dStore } from "@/state/sim3d-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Sim3dScene = dynamic(() => import("@/sim3d/sim3d-scene").then((module) => module.Sim3dScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#101B2B] text-xs text-slate-400">正在加载 3D 物理模拟…</div>,
});

/** 默认测试赛道：主分支用户草稿「1111」，32 个模块，几何正确 */
const TEST_TRACK = trackSchema.parse(track1111);
const TRACKS = [TEST_TRACK, ...BUILTIN_TRACKS];

/** 3D 小车模拟页面：Rapier 刚体物理，与 2D 模拟完全独立 */
export default function SimulatorPage() {
  const [trackIndex, setTrackIndex] = useState(0);
  const resetKey = useSim3dStore((state) => state.resetKey);
  const track = TRACKS[trackIndex] ?? TRACKS[0]!;
  const { layout, scene, coreLayout } = useMemo(() => {
    const analyzed = analyzeTrack(track);
    return {
      coreLayout: analyzed.layout,
      layout: buildTrackLayout(analyzed.layout),
      scene: buildVisualScene(analyzed.layout, "height"),
    };
  }, [track]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#101B2B]">
      <Sim3dScene scene={scene} layout={layout} coreLayout={coreLayout} trackId={track.id} resetKey={resetKey} />
      <Sim3dControls />

      {/* 赛道选择 */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-10 max-w-[calc(100%-24px)] rounded-lg border bg-card/95 p-2 shadow-sm backdrop-blur-sm">
        <div className="mb-1.5 text-[11px] text-muted-foreground">选择赛道 · 3D 刚体模拟</div>
        <div className="flex flex-wrap gap-1">
          {TRACKS.map((item, index) => (
            <Button
              key={item.id}
              size="xs"
              variant={index === trackIndex ? "secondary" : "ghost"}
              aria-pressed={index === trackIndex}
              title={item.name}
              onClick={() => { setTrackIndex(index); useSim3dStore.getState().reset(); }}
              className={cn(index === trackIndex && "font-medium")}
            >
              {item.name}
            </Button>
          ))}
        </div>
      </div>
    </main>
  );
}
