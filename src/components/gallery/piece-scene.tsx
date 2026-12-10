"use client";

import { useMemo } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { VisualScene } from "@/render3d/visual-scene";
import { buildVisualSceneFor3D } from "@/render3d/visual-scene-data";
import type { MeshColorMode } from "@/render3d/geometry";

/** 详情页的完整 3D 模型：与江门 Canvas 同源，可鼠标 / 触摸 360° 环绕 */
export function PieceScene({ defId, colorMode = "height" }: { defId: string; colorMode?: MeshColorMode }) {
  const scene = useMemo(() => {
    const def = getPieceDef(defId);
    return def ? buildVisualSceneFor3D(buildPiecePreviewLayout(def), colorMode) : null;
  }, [defId, colorMode]);

  if (!scene) return null;
  return (
    <div className="absolute inset-0">
      <VisualScene scene={scene} trackId={defId} showLabels={false} />
    </div>
  );
}
