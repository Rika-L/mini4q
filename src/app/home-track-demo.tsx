"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Piece } from "@/core/model/types";
import { createPiece } from "@/core/model/factory";
import { analyzeTrack } from "@/core/geom";
import { drawTrack } from "@/render2d/draw";
import { fitCamera, type Camera } from "@/render2d/camera";
import type { Track } from "@/core/model/types";

/** 首页的赛道片段：真实调用编辑器的几何内核与 2D 绘制器，点击按钮往赛道追加一段 */
const PIECES = [
  { id: "straight-full", label: "全长直道" },
  { id: "corner-90", label: "90° 弯道" },
  { id: "bank-30", label: "30° 横坡" },
] as const;

/** 固定 id/uid/时间：避免 Client Component 预渲染时 new Date / randomUUID 被判为不稳定值 */
const DEMO_TIME = "2026-01-01T00:00:00.000Z";

/** 首页展示用：用真实赛道模块自由摆放拼出「JM」轮廓（江门首字母）。
 *  每项：[零件, x, y, 入口朝向(度), flip]。J 用 90° 弯做圆钩，M 用直道走斜线。
 *  朝向：0 右 / 90 下 / 180 左 / 270 上。 */
const JM_PIECES: Array<[string, number, number, number, boolean?]> = [
  // ===== J：顶横 → 右上圆弯 → 右竖 → 右下圆弯 → 底部左勾 =====
  ["straight-full", 0, 0, 0],
  ["straight-full", 120, 0, 0],
  ["corner-90", 240, 0, 0, false],   // 右上角弯，出口(300,60)朝下
  ["straight-full", 300, 60, 90],
  ["straight-full", 300, 180, 90],
  ["corner-90", 300, 300, 90, false], // 右下角弯，出口(240,360)朝左
  ["straight-full", 240, 360, 180],   // 底部左勾
  // ===== M：左竖 → 斜下 → 斜上 → 右竖 =====
  ["straight-full", 420, 240, 270],
  ["straight-full", 420, 120, 270],
  ["straight-full", 420, 0, 63.4],
  ["straight-full", 473.7, 107.3, 63.4],
  ["straight-full", 527.5, 214.6, 296.6],
  ["straight-full", 581.2, 107.3, 296.6],
  ["straight-full", 634.9, 0, 90],
  ["straight-full", 634.9, 120, 90],
];

function makeDemoTrack(): Track {
  const pieces: Piece[] = [];
  JM_PIECES.forEach(([defId, x, y, heading, flip], index) => {
    pieces.push({
      uid: `jm-${index}`,
      defId,
      turn: 0,
      flip: flip ?? false,
      free: { x, y, heading },
    });
  });
  return {
    version: 1,
    id: "demo-track",
    name: "JM 拼图",
    rails: 5,
    createdAt: DEMO_TIME,
    updatedAt: DEMO_TIME,
    pieces,
  };
}

export function HomeTrackDemo() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [track, setTrack] = useState<Track>(makeDemoTrack);
  const [pulse, setPulse] = useState(0);
  const [grown, setGrown] = useState(0);

  const limit = grown === 0 ? track.pieces.length : grown;
  const visibleTrack = useMemo(
    () => (limit >= track.pieces.length ? track : { ...track, pieces: track.pieces.slice(0, limit) }),
    [track, limit],
  );
  const visibleLayout = useMemo(() => analyzeTrack(visibleTrack).layout, [visibleTrack]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      // 尺寸变化后必须同步 canvas 像素尺寸，否则窗口缩放会拉伸模糊
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const camera: Camera = fitCamera(visibleLayout.stats.bounds, width, height, 36, 1.6);
      drawTrack(ctx, visibleLayout, camera, { width, height }, dpr, {
        showGrid: false,
        showLabels: false,
        colorMode: "height",
        planFootprint: true,
      });

      // 生长动画期间：在最新一段末端画一个发光尖端，像车头正在铺出赛道
      const growing = limit < track.pieces.length;
      const tipPiece = visibleLayout.pieces[visibleLayout.pieces.length - 1];
      if (growing && tipPiece) {
        const tip = {
          x: width / 2 + (tipPiece.exit.x - camera.x) * camera.scale,
          y: height / 2 + (tipPiece.exit.y - camera.y) * camera.scale,
        };
        const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 26);
        glow.addColorStop(0, "rgba(217,43,33,.85)");
        glow.addColorStop(0.35, "rgba(217,43,33,.35)");
        glow.addColorStop(1, "rgba(217,43,33,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d92b21";
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [visibleLayout, pulse, track.pieces.length]);

  // 首屏赛道逐段生长：只在用户没有要求减少动态时播放
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const total = track.pieces.length;
    let frame = 0;
    setGrown(1);
    const timer = window.setInterval(() => {
      frame += 1;
      setGrown(frame);
      if (frame >= total) window.clearInterval(timer);
    }, 130);
    return () => window.clearInterval(timer);
  }, [track.pieces.length]);

  const add = useCallback((id: string) => {
    setTrack((current) => ({
      ...current,
      pieces: [...current.pieces, createPiece(id, { autoTurn: id === "corner-90" })],
    }));
    setGrown(0);
    setPulse((n) => n + 1);
  }, []);

  const reset = useCallback(() => {
    setTrack(makeDemoTrack());
    setGrown(0);
    setPulse((n) => n + 1);
  }, []);

  return (
    <div data-ui className="bg-white text-[#0a0a0a]" style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* 顶部工具条：真实的操作行 */}
      <div className="flex items-center justify-between border-b border-black/10 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold">赛道 01</span>
          <span className="bg-[#f2f2f2] px-1.5 py-0.5 text-[13px] text-[#6b6b6b]">
            {track.pieces.length} 段
          </span>
        </div>
        <button onClick={reset} className="text-[13px] text-[#6b6b6b] hover:text-[#d92b21]">
          重置
        </button>
      </div>

      {/* 赛道画布：真实渲染 */}
      <canvas ref={canvasRef} className="block h-[340px] w-full sm:h-[420px]" />

      {/* 模块按钮：点击真的追加 */}
      <div className="flex flex-wrap items-center gap-2 border-t border-black/10 px-4 py-3">
        <span className="mr-1 text-[13px] text-[#6b6b6b]">追加</span>
        {PIECES.map((piece) => (
          <button
            key={piece.id}
            onClick={() => add(piece.id)}
            className="rounded-sm border border-black/15 bg-white px-2.5 py-1.5 text-[13px] hover:border-[#d92b21] hover:text-[#d92b21]"
          >
            + {piece.label}
          </button>
        ))}
        <span className="ml-auto text-[13px] text-[#6b6b6b]">1 px = 1 cm</span>
      </div>
    </div>
  );
}
