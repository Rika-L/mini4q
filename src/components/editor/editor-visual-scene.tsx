"use client";

import { useMemo } from "react";
import type { TrackLayout } from "@/core/geom";
import type { MeshColorMode } from "@/render3d/geometry";
import { VisualScene } from "@/render3d/visual-scene";
import { buildVisualSceneFor3D } from "@/render3d/visual-scene-data";

export interface EditorVisualSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
  selectedUids?: readonly string[];
  showLabels?: boolean;
  trackId: string;
}

/** 编辑器 3D 视图：直接复用江门 Canvas 的场景数据，不再走旧简化建模 */
export function EditorVisualScene({
  layout,
  colorMode,
  selectedUid,
  selectedUids,
  showLabels,
  trackId,
}: EditorVisualSceneProps) {
  const scene = useMemo(() => buildVisualSceneFor3D(layout, colorMode), [layout, colorMode]);

  return (
    <VisualScene
      scene={scene}
      trackId={trackId}
      selectedUid={selectedUid}
      selectedUids={selectedUids}
      showLabels={showLabels}
    />
  );
}

export default EditorVisualScene;
