"use client";

import { HEIGHT_BANDS } from "@/render2d/height-color";
import { useEditorStore } from "@/state/editor-store";

/**
 * 高度着色的图例：像饼图的图例一样，说明每种颜色代表的路面高度范围。
 * 只在「按高度着色」时显示。
 */
export function HeightLegend() {
  const colorMode = useEditorStore((state) => state.colorMode);
  if (colorMode !== "height") return null;

  return (
    <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border bg-background/90 px-3 py-2 shadow-sm backdrop-blur max-md:left-3 max-md:px-2 max-md:py-1.5">
      <p className="mb-1.5 text-xs font-medium max-md:mb-1">路面高度 <span className="text-muted-foreground">mm</span></p>
      <ul className="flex flex-col gap-1 max-md:flex-row max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-1">
        {[...HEIGHT_BANDS].reverse().map((band) => (
          <li key={band.label} className="flex items-center gap-2 text-xs">
            <span className="h-3 w-5 shrink-0 rounded-sm border border-black/10" style={{ background: band.color }} />
            <span className="tabular-nums text-muted-foreground max-md:hidden">{band.label}</span>
            <span className="hidden tabular-nums text-muted-foreground max-md:inline">{band.short}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
