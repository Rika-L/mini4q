import type { PieceDef } from "@/core/model/types";
import { formatProfileHeightMm, heightProfileGeometry, PROFILE_BASELINE_Y, PROFILE_HEIGHT, PROFILE_WIDTH } from "./height-profile-utils";

/** 高度剖面曲线：和编辑器共用 heightAt，直接反映预览模型的高差 */
export function HeightProfile({ def }: { def: PieceDef }) {
  const { points, groundY, entryHeight, exitHeight } = heightProfileGeometry(def);
  const showGround = groundY >= 0 && groundY <= PROFILE_HEIGHT;

  return (
    <div className="rounded-lg border bg-slate-50 p-3">
      <svg viewBox={`0 0 ${PROFILE_WIDTH} ${PROFILE_HEIGHT}`} className="h-24 w-full" role="img" aria-label={`${def.name} 高度剖面`}>
        {showGround && <line x1="0" y1={groundY} x2={PROFILE_WIDTH} y2={groundY} stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />}
        <polyline points={points} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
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
