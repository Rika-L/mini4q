"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { buildVisualScene } from "@/jiangmen/adapter";
import { Sim3dControls } from "@/components/simulator/sim3d-controls";
import { useSim3dStore } from "@/state/sim3d-store";
import track111 from "@/sim3d/fixtures/track-111.json";

const Sim3dScene = dynamic(() => import("@/sim3d/sim3d-scene").then((module) => module.Sim3dScene), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#101B2B] text-xs text-slate-400">正在加载 3D 物理模拟…</div>,
});

/** 用户指定的唯一默认赛道：浏览器赛道 111 / 基线刷新测试。 */
const TRACK = trackSchema.parse(track111);

/** 3D 小车模拟页面：Rapier 刚体物理，与 2D 模拟完全独立 */
export default function SimulatorPage() {
  const resetKey = useSim3dStore((state) => state.resetKey);
  const { layout, scene, coreLayout } = useMemo(() => {
    const analyzed = analyzeTrack(TRACK);
    return {
      coreLayout: analyzed.layout,
      layout: buildTrackLayout(analyzed.layout),
      scene: buildVisualScene(analyzed.layout, "height"),
    };
  }, []);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#101B2B]">
      <Sim3dScene scene={scene} layout={layout} coreLayout={coreLayout} trackId={TRACK.id} resetKey={resetKey} />
      <Sim3dControls />
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg border bg-card/95 px-3 py-2 text-xs shadow-sm backdrop-blur-sm">
        <div className="font-medium">111 · 基线刷新测试</div>
        <div className="text-[11px] text-muted-foreground">五轨物理模拟 · 换道器可用</div>
      </div>
    </main>
  );
}
