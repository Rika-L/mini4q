"use client";

import { HEIGHT_BANDS, HEIGHT_GRADIENT_CSS } from "@/render2d/height-color";
import { useEditorStore } from "@/state/editor-store";

/**
 * 高度着色的图例：一条连续的渐变色带，标注几个参考高度。
 * 只在「按高度着色」时显示；任意高度都按渐变取色，刻度只是参考。
 */
export function HeightLegend() {
  const colorMode = useEditorStore((state) => state.colorMode);
  if (colorMode !== "height") return null;

  // 地面到 300 mm 是常见叠坡范围，末档在色带顶端单独标出
  const marks = HEIGHT_BANDS.filter((band) => band.max <= 300);

  return (
    <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border bg-background/90 px-3 py-2 shadow-sm backdrop-blur max-md:left-3 max-md:px-2 max-md:py-1.5">
      <p className="mb-1.5 text-xs font-medium max-md:mb-1">
        路面高度 <span className="text-muted-foreground">mm</span>
      </p>
      <div className="flex items-stretch gap-2">
        <div className="h-24 w-3 shrink-0 rounded-sm border border-black/10 max-md:h-16" style={{ background: HEIGHT_GRADIENT_CSS }} />
        <ul className="flex h-24 flex-col justify-between text-xs max-md:h-16">
          {[...marks].reverse().map((band) => (
            <li key={band.label} className="flex items-center gap-1 leading-none tabular-nums text-muted-foreground">
              {band.max}
            </li>
          ))}
          <li className="leading-none tabular-nums text-muted-foreground">600+</li>
        </ul>
      </div>
    </div>
  );
}
