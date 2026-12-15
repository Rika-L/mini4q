"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { buildLayout } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import type { Track } from "@/core/model/types";
import { buildVisualScene } from "@/jiangmen/adapter";
import { FreeBodyControls } from "@/components/simulator/freebody-controls";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import { getRepository } from "@/storage/local-repository";
import type { SavedTrackMeta } from "@/storage/repository";
import track111 from "@/sim3d/fixtures/track-111.json";

const FreeBodySimScene = dynamic(() => import("@/sim3d/freebody-scene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center bg-[#101B2B] text-xs text-slate-400">正在加载 3D 物理模拟…</div>,
});

/** 用户指定的唯一默认赛道：浏览器赛道 111 / 基线刷新测试。 */
const TRACK = trackSchema.parse(track111);
const DEFAULT_OPTION = "__default__";

function startUidFor(track: Track): string | undefined {
  return track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
}

/** 3D 小车模拟页面：Rapier 刚体物理，与 2D 模拟完全独立 */
export default function SimulatorPage() {
  const resetKey = useFreeBodySimStore((state) => state.resetKey);
  const lane = useFreeBodySimStore((state) => state.lane);
  const reset = useFreeBodySimStore((state) => state.reset);
  const [savedTracks, setSavedTracks] = useState<SavedTrackMeta[]>([]);
  const [selectedId, setSelectedId] = useState(DEFAULT_OPTION);
  const [activeTrack, setActiveTrack] = useState<Track>(TRACK);
  const startUid = useMemo(() => startUidFor(activeTrack), [activeTrack]);
  const scene = useMemo(() => {
    return buildVisualScene(buildLayout(activeTrack), "height");
  }, [activeTrack]);

  useEffect(() => {
    let cancelled = false;
    void getRepository().list()
      .then((items) => { if (!cancelled) setSavedTracks(items); })
      .catch(() => { if (!cancelled) setSavedTracks([]); });
    return () => { cancelled = true; };
  }, []);

  const selectTrack = useCallback(async (id: string) => {
    setSelectedId(id);
    if (id === DEFAULT_OPTION) {
      setActiveTrack(TRACK);
      reset();
      return;
    }
    try {
      const raw = await getRepository().get(id);
      if (!raw) {
        toast.error("这条赛道已经不存在");
        setSelectedId(DEFAULT_OPTION);
        setActiveTrack(TRACK);
        return;
      }
      setActiveTrack(trackSchema.parse(raw));
      reset();
    } catch {
      toast.error("赛道加载失败，请重试");
      setSelectedId(DEFAULT_OPTION);
      setActiveTrack(TRACK);
    }
  }, [reset]);

  useEffect(() => {
    (window as Window & { __simSavedTrackPicker?: { ids: () => string[]; select: (id: string) => Promise<void> } }).__simSavedTrackPicker = {
      ids: () => [DEFAULT_OPTION, ...savedTracks.map((item) => item.id)],
      select: selectTrack,
    };
    return () => {
      delete (window as Window & { __simSavedTrackPicker?: unknown }).__simSavedTrackPicker;
    };
  }, [savedTracks, selectTrack]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#101B2B]">
      <FreeBodySimScene scene={scene} trackId={activeTrack.id} resetKey={resetKey} lane={lane} startUid={startUid} />
      <FreeBodyControls trackName={activeTrack.id === TRACK.id ? "111 · 基线刷新测试" : activeTrack.name} />
      <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center gap-1.5 rounded-lg border bg-card/95 px-2 py-1.5 text-xs shadow-sm backdrop-blur-sm sm:right-auto">
        <div className="mr-1 max-w-[180px] flex-1 sm:flex-none">
          <div className="truncate font-medium">{activeTrack.id === TRACK.id ? "111 · 基线刷新测试" : activeTrack.name}</div>
          <div className="truncate text-[11px] text-muted-foreground">自由刚体模拟 · 与车道出入口无关</div>
        </div>
        <span className="whitespace-nowrap text-muted-foreground">模拟赛道</span>
        <Select value={selectedId} onValueChange={(value) => { if (value !== null) void selectTrack(value); }}>
          <SelectTrigger size="sm" className="h-8 w-[min(220px,calc(100vw-2.5rem))] text-xs sm:h-7" aria-label="选择模拟赛道">
            <SelectValue placeholder="选择赛道" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_OPTION}>111 · 基线刷新测试</SelectItem>
            {savedTracks.map((item) => (
              <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedId !== DEFAULT_OPTION && (
          <Button size="xs" variant="ghost" onClick={() => void selectTrack(DEFAULT_OPTION)}>恢复默认</Button>
        )}
      </div>
    </main>
  );
}
