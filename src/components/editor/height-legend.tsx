"use client";

import { HEIGHT_GRADIENT_CSS, HEIGHT_SCALE_MAX } from "@/render2d/height-color";
import { useEditorStore } from "@/state/editor-store";

const HEIGHT_MARKS = [0, 300, 600];

/**
 * 高度着色的图例：一条连续的渐变色带，标注几个参考高度。
 * 只在「按高度着色」时显示；任意高度都按渐变取色，刻度只是参考。
 */
export function HeightLegend() {
  const colorMode = useEditorStore((state) => state.colorMode);
  if (colorMode !== "height") return null;

  // 色带自下而上由地面(0)升到封顶层（HEIGHT_SCALE_MAX）；刻度必须按高度定位，
  // 否则「高处深色」会被读成反的。顶端单独标封顶值，避免与 600 刻度混淆。
  // 性能监视器固定在左上，窄屏时图例保持右上，否则两者重叠
  return (
    <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border bg-background/90 px-3 py-2 shadow-sm backdrop-blur max-md:px-2 max-md:py-1.5">
      <p className="mb-1.5 text-xs font-medium max-md:mb-1">
        路面高度 <span className="text-muted-foreground">mm</span>
      </p>
      <div className="flex items-stretch gap-2">
        <div className="h-24 w-3 shrink-0 rounded-sm border border-black/10 max-md:h-16" style={{ background: HEIGHT_GRADIENT_CSS }} />
        <ul className="relative h-24 w-8 text-xs max-md:h-16">
          {HEIGHT_MARKS.map((z) => (
            <li
              key={z}
              className="absolute right-0 -translate-y-1/2 leading-none tabular-nums text-muted-foreground"
              style={{ bottom: `${(z / HEIGHT_SCALE_MAX) * 100}%` }}
            >
              {z}
            </li>
          ))}
          <li className="absolute right-0 top-0 leading-none tabular-nums text-muted-foreground">{HEIGHT_SCALE_MAX}+</li>
        </ul>
      </div>
    </div>
  );
}
