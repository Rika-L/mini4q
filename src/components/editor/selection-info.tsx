"use client";

import { X } from "lucide-react";
import { isPortConnected, type TrackLayout } from "@/core/geom";
import { isTurningPath } from "@/core/model/types";
import { heightBandLabel, heightColor } from "@/render2d/height-color";
import { categoryLabel, heightLabel, lengthLabel, pairingHint, rollLabel, sizeLabel } from "@/lib/piece-format";
import { Button } from "@/components/ui/button";
import { turnModeOf, useEditorStore, TURN_MODE_LABELS } from "@/state/editor-store";

/**
 * 选中模块的信息卡片：名称、尺寸、高度、横坡、转角、摆放状态和数据来源。
 * 显示在画布左下角，点右上角的 × 或按 Esc 取消选中。
 */
export function SelectionInfo({ layout }: { layout: TrackLayout }) {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const select = useEditorStore((state) => state.select);
  const piece = layout.pieces.find((p) => p.piece.uid === selectedUid);
  if (!piece?.def) return null;
  const def = piece.def;

  const maxZ = piece.samples.centerline.reduce((max, s) => Math.max(max, s.z), piece.entry.z);
  // 模块不分头尾：分别显示两端的连接状态，断点一眼可见
  const entryConnected = isPortConnected(layout.pieces, piece.index, "entry");
  const exitConnected = isPortConnected(layout.pieces, piece.index, "exit");
  const rows: { label: string; value: string }[] = [
    { label: "占地", value: sizeLabel(def) },
    { label: "中心线", value: lengthLabel(def) },
    { label: "圈长", value: `${def.lapLength.toFixed(2)} m` },
    { label: "高度特征", value: heightLabel(def) },
  ];
  const roll = rollLabel(def);
  if (roll) rows.push({ label: "横坡", value: roll });
  if (piece.piece.turn !== 0) rows.push({ label: "入口转角", value: `${piece.piece.turn}°` });
  if (isTurningPath(def.path)) rows.push({ label: "转向", value: TURN_MODE_LABELS[turnModeOf(piece.piece)] });
  // 弯道用转向三态，但用户仍可手动镜像；两者分开显示，避免镜像状态被转向信息吞掉
  if (piece.flip) rows.push({ label: "镜像", value: "已镜像" });
  rows.push({ label: "入口", value: entryConnected ? "已接到其他模块" : "悬空，未接到任何端口" });
  rows.push({ label: "出口", value: exitConnected ? "已接到其他模块" : "悬空，未接到任何端口" });
  rows.push({ label: "数据来源", value: def.source === "spec" ? "零件规范" : "估算，待校准" });

  const hint = pairingHint(def) ?? def.note ?? null;

  return (
    <section
      aria-label="选中模块的信息"
      className="pointer-events-none absolute bottom-3 left-3 z-10 w-[17rem] max-w-[calc(100%-1.5rem)] rounded-lg border bg-background/95 shadow-md backdrop-blur max-md:bottom-2 max-md:left-2 max-md:right-2 max-md:w-auto max-md:max-w-none"
    >
      <div className="flex items-start justify-between gap-2 border-b px-3 py-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">
            <span className="mr-1.5 text-muted-foreground">第 {piece.index + 1} 个</span>
            {def.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {categoryLabel(def.category)}
            {def.challenge ? " · 难点" : ""}
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" className="pointer-events-auto -mr-1" aria-label="取消选中" onClick={() => select(null)}>
          <X className="size-3.5" />
        </Button>
      </div>

      <div className="px-3 py-2">
        <div className="mb-2 flex items-center gap-2 rounded-md bg-muted px-2 py-1.5 text-xs">
          <span className="h-3 w-5 shrink-0 rounded-sm border border-black/10" style={{ background: heightColor(maxZ) }} />
          <span className="tabular-nums">
            入口 {Math.round(piece.entry.z)} mm → 出口 {Math.round(piece.exit.z)} mm，最高 {Math.round(maxZ)} mm
          </span>
          <span className="ml-auto shrink-0 text-muted-foreground">{heightBandLabel(maxZ)}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className={(row.label === "入口" && !entryConnected) || (row.label === "出口" && !exitConnected) ? "font-medium text-amber-600" : undefined}>{row.value}</dd>
            </div>
          ))}
        </dl>
        {hint && <p className="mt-2 border-t pt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          <span className="max-md:hidden">Shift+点击连选 · Shift+拖动空白框选</span>
          <span className="md:hidden">在「更多」里开启多选后可连选，双指缩放画布</span>
        </p>
      </div>
    </section>
  );
}
