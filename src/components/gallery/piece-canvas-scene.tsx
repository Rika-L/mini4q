"use client";

import { useMemo, useState } from "react";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { CanvasTrackScene } from "@/render3d/canvas-scene";
import { Toggle } from "@/components/ui/toggle";

/**
 * 图鉴详情页的单个模型：运行江门四驱联盟 Canvas 画法，与 2D 平面图、three.js 模型并排对照。
 * 列表缩略图仍使用静态 Canvas，避免几十个零件同时构建完整场景。
 */
export function PieceCanvasScene({ defId }: { defId: string }) {
  const [freeView, setFreeView] = useState(false);
  const layout = useMemo(() => {
    const def = getPieceDef(defId);
    return def ? buildPiecePreviewLayout(def) : null;
  }, [defId]);

  if (!layout) return null;

  return (
    <div className="absolute inset-0">
      <CanvasTrackScene layout={layout} selectedUid={null} showLabels={false} freeView={freeView} />
      <div className="absolute left-2 top-2 z-10">
        <Toggle
          size="sm"
          variant="outline"
          pressed={freeView}
          onPressedChange={setFreeView}
          title="江门四驱联盟自由视角：拖动旋转、滚轮缩放、右键或双指平移"
          className="border-slate-600 bg-slate-900/75 text-slate-200 hover:bg-slate-800 hover:text-white data-[state=on]:bg-slate-700 data-[state=on]:text-white"
        >
          自由视角
        </Toggle>
      </div>
    </div>
  );
}
