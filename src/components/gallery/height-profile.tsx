import { heightAt } from "@/core/geom";
import { MUSASABI_T } from "@/core/catalog/musasabi-spec";
import type { PieceDef } from "@/core/model/types";

const MUSASABI_GAP_START = MUSASABI_T.launchEnd;
const MUSASABI_GAP_END = MUSASABI_T.landStart;

/** 高度剖面曲线：和编辑器共用 heightAt，直接反映预览模型的高差 */
export function HeightProfile({ def }: { def: PieceDef }) {
  const steps = 96;
  const isMusasabi = def.special === "musasabi";
  const values = Array.from({ length: steps + 1 }, (_, i) => heightAt(def.height, i / steps, 0));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const range = Math.max(1, max - min);
  const xOf = (t: number) => t * 300;
  const yOf = (z: number) => 70 - ((z - min) / range) * 56;
  const polyline = values
    .map((z, i) => ({ t: i / steps, x: xOf(i / steps), y: yOf(z) }))
    .filter((point) => !isMusasabi || point.t <= MUSASABI_GAP_START || point.t >= MUSASABI_GAP_END)
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");
  const gapX1 = xOf(MUSASABI_GAP_START);
  const gapX2 = xOf(MUSASABI_GAP_END);
  const gapY = yOf(max);

  return (
    <div className="rounded-lg border bg-slate-50 p-3">
      <svg viewBox="0 0 300 92" className="h-24 w-full" role="img" aria-label={`${def.name} 高度剖面`}>
        <line x1="0" y1="70" x2="300" y2="70" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
        <polyline points={polyline} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
        {isMusasabi && (
          <>
            <path
              d={`M ${gapX1.toFixed(1)} ${gapY.toFixed(1)} Q ${((gapX1 + gapX2) / 2).toFixed(1)} ${(gapY - 18).toFixed(1)} ${gapX2.toFixed(1)} ${gapY.toFixed(1)}`}
              fill="none"
              stroke="#f97316"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            <text x={((gapX1 + gapX2) / 2).toFixed(1)} y={(gapY - 22).toFixed(1)} fontSize="10" fill="#ea580c" textAnchor="middle">
              腾空换道
            </text>
          </>
        )}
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
