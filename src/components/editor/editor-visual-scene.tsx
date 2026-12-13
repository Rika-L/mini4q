"use client";

import { useMemo, type RefObject } from "react";
import type { TrackLayout } from "@/core/geom";
import { buildVisualScene } from "@/jiangmen/adapter";
import type { MeshColorMode } from "@/render3d/geometry";
import { VisualScene } from "@/render3d/visual-scene";

export interface EditorVisualSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
  selectedUids?: readonly string[];
  showLabels?: boolean;
  trackId: string;
  captureRef?: RefObject<(() => string | null) | null>;
}

/** 编辑器 3D 视图：直接复用江门 Canvas 的场景数据，不再走旧简化建模 */
export function EditorVisualScene({
  layout,
  colorMode,
  selectedUid,
  selectedUids,
  showLabels,
  trackId,
  captureRef,
}: EditorVisualSceneProps) {
  const scene = useMemo(() => buildVisualScene(layout, colorMode), [layout, colorMode]);

  return (
    <VisualScene
      scene={scene}
      trackId={trackId}
      selectedUid={selectedUid}
      selectedUids={selectedUids}
      showLabels={showLabels}
      captureRef={captureRef}
      glCapture={Boolean(captureRef)}
    />
  );
}

export default EditorVisualScene;
