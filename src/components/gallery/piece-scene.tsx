"use client";

import { useMemo } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { TrackScene } from "@/render3d/track-scene";
import type { MeshColorMode } from "@/render3d/geometry";

/** 详情页的完整 3D 模型：复用编辑器场景，可鼠标 / 触摸 360° 环绕 */
export function PieceScene({ defId, colorMode = "height" }: { defId: string; colorMode?: MeshColorMode }) {
  const layout = useMemo(() => {
    const def = getPieceDef(defId);
    return def ? buildPiecePreviewLayout(def) : null;
  }, [defId]);

  if (!layout) return null;
  return (
    <div className="absolute inset-0">
      <TrackScene layout={layout} colorMode={colorMode} selectedUid={null} trackId={defId} />
    </div>
  );
}
