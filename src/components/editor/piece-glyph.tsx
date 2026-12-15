"use client";

import { useEffect, useRef } from "react";
import type { PieceDef, RollSpec } from "@/core/model/types";
import { kunlunMatch } from "@/core/catalog/kunlun-map";
import { TONE_FILL, TONE_LINE } from "@/render2d/draw";
import { drawJiangmenPieceThumbnail } from "@/render2d/jiangmen-thumbnail";

const TAU = 2 * Math.PI;

/**
 * 模块缩略图：优先调用江门四驱联盟 2D 预览，让模块库里看到的形状和画布一致。
 * 没有数据库映射的模块回退到旧的手绘示意图。
 */

const W = 48;
const H = 32;

export function PieceGlyph({ def, flip = false }: { def: PieceDef; flip?: boolean }) {
  const mapped = def.kunlunId ?? kunlunMatch(def.id)?.id;
  if (!mapped) return <FallbackGlyph def={def} flip={flip} />;
  return <JiangmenGlyph def={def} flip={flip} />;
}

function JiangmenGlyph({ def, flip }: { def: PieceDef; flip: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(W * dpr);
    const height = Math.round(H * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawJiangmenPieceThumbnail(ctx, def, flip, W, H, dpr);
  }, [def, flip]);

  return <canvas ref={canvasRef} className="block size-12 shrink-0" aria-hidden="true" />;
}

/** 无数据库映射时的兼容画法：按路径、高度剖面和家族色画一个简单示意图 */
function FallbackGlyph({ def, flip = false }: { def: PieceDef; flip?: boolean }) {
  const fill = TONE_FILL[def.tone];
  const line = TONE_LINE[def.tone];
  const mirror = flip ? "scale(-1,1) translate(-48,0)" : undefined;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block size-12 shrink-0"
      aria-hidden="true"
      style={{ transform: mirror }}
    >
      <Band d={bandPath(def)} fill={fill} line={line} />
      {def.height.kind !== "flat" && <Profile def={def} />}
      {def.roll !== undefined && <BankMark roll={def.roll} />}
    </svg>
  );
}

/** 赛道带的宽度（缩略图单位） */
const BAND = 12;

/** 赛道带的中心线 */
function bandPath(def: PieceDef): string {
  const { path } = def;
  const mid = H / 2;
  if (path.kind === "arc") {
    // 用四分之一到半圆之间的弧表示弯道，角度越大弧越长
    const r = 18;
    const sweep = Math.min(180, path.angle);
    const start = { x: 4, y: mid + r * Math.cos((sweep * Math.PI) / 360) };
    const cx = 4 + r * Math.sin((sweep * Math.PI) / 360);
    const cy = start.y;
    const a0 = -90 - sweep / 2;
    const a1 = -90 + sweep / 2;
    const p = (a: number) => ({ x: cx + r * Math.cos((a * Math.PI) / 180), y: cy + r * Math.sin((a * Math.PI) / 180) });
    const s = p(a0);
    const e = p(a1);
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 0 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
  }
  if (path.kind === "s") {
    const sign = path.shift < 0 ? 1 : -1;
    return `M 4 ${mid} C 18 ${mid}, 20 ${(mid + sign * 10).toFixed(1)}, 28 ${(mid + sign * 10).toFixed(1)} S 38 ${mid}, 44 ${mid}`;
  }
  if (path.kind === "bezier") {
    const scale = Math.min(40 / Math.max(1, Math.abs(path.out.x)), 24 / Math.max(1, Math.abs(path.out.y)));
    const x = path.out.x * scale;
    const y = -path.out.y * scale;
    const turn = (path.turn * Math.PI) / 180;
    const chord = Math.hypot(x, y);
    const radians = Math.abs(path.turn * Math.PI) / 180;
    const radius = radians < 1e-9 ? chord : chord / (2 * Math.sin(radians / 2));
    const handle = (4 / 3) * Math.tan(radians / 4) * radius;
    const c1 = { x: handle, y: 0 };
    const c2 = { x: x - handle * Math.cos(turn), y: y - handle * Math.sin(turn) };
    return `M 4 ${mid} C ${(4 + c1.x).toFixed(1)} ${mid}, ${(4 + c2.x).toFixed(1)} ${(mid + c2.y).toFixed(1)}, ${(4 + x).toFixed(1)} ${(mid + y).toFixed(1)}`;
  }
  return `M 4 ${mid} L 44 ${mid}`;
}

function Band({ d, fill, line }: { d: string; fill: string; line: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={line} strokeWidth={BAND + 2} strokeLinecap="butt" />
      <path d={d} fill="none" stroke={fill} strokeWidth={BAND} strokeLinecap="butt" />
      <path d={d} fill="none" stroke="rgba(51, 65, 85, 0.35)" strokeWidth={1} strokeDasharray="3 3" />
    </>
  );
}

/** 高度剖面的小曲线，画在赛道带上方 */
function Profile({ def }: { def: PieceDef }) {
  const points: string[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const z = profileHeight(def, t);
    points.push(`${(6 + (t * 36)).toFixed(1)},${(9 - z * 6).toFixed(1)}`);
  }
  return (
    <>
      <polyline points={points.join(" ")} fill="none" stroke="rgba(15, 23, 42, 0.75)" strokeWidth={1.5} strokeLinejoin="round" />
      <line x1={6} y1={9} x2={42} y2={9} stroke="rgba(15, 23, 42, 0.2)" strokeWidth={1} strokeDasharray="2 2" />
    </>
  );
}

/** 高度剖面在比例 t 处的相对高度，缩放到 -1～1.5 之间 */
function profileHeight(def: PieceDef, t: number): number {
  const h = def.height;
  switch (h.kind) {
    case "slope":
      return (t - 0.5) * Math.sign(h.rise) * 1.2;
    case "hump":
      return Math.sin(Math.PI * h.peaks * t) ** 2 * 1.4;
    case "wave":
      return Math.sin(TAU * h.cycles * t);
    case "drop":
      return t < 1 ? 1.2 : -0.8;
    case "profile": {
      const samples = h.samples;
      const sampleCount = samples.length;
      let max = 0.001;
      for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
        const sample = samples[sampleIndex]!;
        const magnitude = Math.abs(sample);
        if (magnitude > max) max = magnitude;
      }
      const p = t * (sampleCount - 1);
      const i = Math.min(Math.floor(p), sampleCount - 2);
      const v = samples[i] + (samples[i + 1] - samples[i]) * (p - i);
      return (v / max) * 1.4;
    }
    case "flat":
      return 0;
  }
}

/** 横坡：在赛道带两端画一粗一细的短横线，表示路面一侧抬高 */
function BankMark({ roll }: { roll: RollSpec }) {
  const fixed = typeof roll === "number";
  const from = fixed ? roll : roll.from;
  const to = fixed ? roll : roll.to;
  const tilt = (deg: number) => Math.min(6, Math.abs(deg) / 12);
  return (
    <>
      <line x1={6} y1={26} x2={10} y2={26 - tilt(from)} stroke="#0f172a" strokeWidth={2} strokeLinecap="round" />
      <line x1={38} y1={26} x2={42} y2={26 - tilt(to)} stroke="#0f172a" strokeWidth={2} strokeLinecap="round" />
    </>
  );
}
