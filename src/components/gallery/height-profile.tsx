import { MUSASABI_T } from "@/core/catalog/musasabi-spec";
import type { PieceDef } from "@/core/model/types";
import { formatProfileHeightMm, heightProfileGeometry, PROFILE_BASELINE_Y, PROFILE_HEIGHT, PROFILE_WIDTH } from "./height-profile-utils";

const MUSASABI_GAP_START = MUSASABI_T.launchEnd;
const MUSASABI_GAP_END = MUSASABI_T.landStart;

/** 高度剖面曲线：和编辑器共用 heightAt，直接反映预览模型的高差 */
export function HeightProfile({ def }: { def: PieceDef }) {
  const isMusasabi = def.special === "musasabi";
  const { points, groundY, entryHeight, exitHeight, gapEdge } = heightProfileGeometry(def, {
    steps: 96,
    gap: isMusasabi ? { start: MUSASABI_GAP_START, end: MUSASABI_GAP_END } : undefined,
  });
  const showGround = groundY >= 0 && groundY <= PROFILE_HEIGHT;

  return (
    <div className="rounded-lg border bg-slate-50 p-3">
      <svg viewBox={`0 0 ${PROFILE_WIDTH} ${PROFILE_HEIGHT}`} className="h-24 w-full" role="img" aria-label={`${def.name} 高度剖面`}>
        {showGround && <line x1="0" y1={groundY} x2={PROFILE_WIDTH} y2={groundY} stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />}
        <polyline points={points} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
        {isMusasabi && gapEdge && (
          <>
            <path
              d={`M ${gapEdge.x1.toFixed(1)} ${gapEdge.y.toFixed(1)} Q ${((gapEdge.x1 + gapEdge.x2) / 2).toFixed(1)} ${(gapEdge.y - 18).toFixed(1)} ${gapEdge.x2.toFixed(1)} ${gapEdge.y.toFixed(1)}`}
              fill="none"
              stroke="#f97316"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            <text x={((gapEdge.x1 + gapEdge.x2) / 2).toFixed(1)} y={(gapEdge.y - 22).toFixed(1)} fontSize="10" fill="#ea580c" textAnchor="middle">
              腾空换道
            </text>
          </>
        )}
        <text x="2" y="88" fontSize="10" fill="#64748b">
          入口 {Math.round(formatProfileHeightMm(entryHeight))} mm
        </text>
        <text x={PROFILE_WIDTH - 2} y="88" fontSize="10" fill="#64748b" textAnchor="end">
          出口 {Math.round(formatProfileHeightMm(exitHeight))} mm
        </text>
      </svg>
    </div>
  );
}
