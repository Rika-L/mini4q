"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { FreeBodyControls } from "@/components/simulator/freebody-controls";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import track111 from "@/sim3d/fixtures/track-111.json";

const FreeBodySimScene = dynamic(() => import("@/sim3d/freebody-scene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#101B2B] text-xs text-slate-400">正在加载 3D 物理模拟…</div>,
});

/** 用户指定的唯一默认赛道：浏览器赛道 111 / 基线刷新测试。 */
const TRACK = trackSchema.parse(track111);

/** 3D 小车模拟页面：Rapier 刚体物理，与 2D 模拟完全独立 */
export default function SimulatorPage() {
  const resetKey = useFreeBodySimStore((state) => state.resetKey);
  const lane = useFreeBodySimStore((state) => state.lane);
  const startUid = useMemo(() => TRACK.pieces.find((piece) => piece.defId.startsWith("start"))?.uid, []);
  const scene = useMemo(() => {
    const analyzed = analyzeTrack(TRACK);
    return buildVisualScene(analyzed.layout, "height");
  }, []);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#101B2B]">
      <FreeBodySimScene scene={scene} trackId={TRACK.id} resetKey={resetKey} lane={lane} startUid={startUid} />
      <FreeBodyControls />
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg border bg-card/95 px-3 py-2 text-xs shadow-sm backdrop-blur-sm">
        <div className="font-medium">111 · 基线刷新测试</div>
        <div className="text-[11px] text-muted-foreground">自由刚体模拟 · 与车道出入口无关</div>
      </div>
    </main>
  );
}
