import { heightAt } from "@/core/geom";
import type { PieceDef } from "@/core/model/types";

/** 高度剖面曲线：和编辑器共用 heightAt，直接反映预览模型的高差 */
export function HeightProfile({ def }: { def: PieceDef }) {
  const steps = 48;
  const values: number[] = new Array(steps + 1);
  let min = 0;
  let max = 0;
  for (let index = 0; index <= steps; index++) {
    const value = heightAt(def.height, index / steps, 0);
    values[index] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const range = Math.max(1, max - min);
  const parts: string[] = new Array(values.length);
  for (let index = 0; index < values.length; index++) {
    parts[index] = `${((index / steps) * 300).toFixed(1)},${(70 - ((values[index]! - min) / range) * 56).toFixed(1)}`;
  }
  const points = parts.join(" ");

  return (
    <div className="rounded-lg border bg-slate-50 p-3">
      <svg viewBox="0 0 300 92" className="h-24 w-full" role="img" aria-label={`${def.name} 高度剖面`}>
        <line x1="0" y1="70" x2="300" y2="70" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
        <polyline points={points} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
        <text x="2" y="88" fontSize="10" fill="#64748b">
          入口 {Math.round(values[0]!)} mm
        </text>
        <text x="298" y="88" fontSize="10" fill="#64748b" textAnchor="end">
          出口 {Math.round(values[values.length - 1]!)} mm
        </text>
      </svg>
    </div>
  );
}
