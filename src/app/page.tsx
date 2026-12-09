import Link from "next/link";
import { ArrowRight, BookOpen, Box, Flag, Gauge, Layers3, Route } from "lucide-react";

const links = [
  {
    href: "/editor",
    label: "赛道编辑器",
    description: "在 2D 画布拼接五轨赛道，3D 自由环绕预览，一键导出布局图。",
    icon: Route,
    accent: "from-blue-500 to-cyan-400",
  },
  {
    href: "/progress",
    label: "开发进度",
    description: "查看各开发步骤的完成情况与最新进展。",
    icon: Gauge,
    accent: "from-violet-500 to-fuchsia-400",
  },
  {
    href: "/catalog",
    label: "零件规范",
    description: "查阅五轨零件的尺寸、圈长、高度与数据来源。",
    icon: BookOpen,
    accent: "from-amber-500 to-orange-400",
  },
  {
    href: "/models",
    label: "零件模型图鉴",
    description: "平铺查看每个零件的 2D 平面图与 3D 立体建模。",
    icon: Box,
    accent: "from-emerald-500 to-teal-400",
  },
];

/** 装饰性五轨赛道：几条并行的圆角路径，呼应编辑器里的五轨车道 */
function TrackArtwork() {
  return (
    <svg viewBox="0 0 520 360" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="lane" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M ${30 + i * 8} 330 C ${30 + i * 8} 180, ${170 + i * 8} ${80 + i * 6}, ${300 + i * 8} ${100 + i * 6} S ${470 + i * 5} ${200 + i * 4}, ${470 + i * 5} 330`}
          fill="none"
          stroke="url(#lane)"
          strokeWidth="5"
          strokeLinecap="round"
          opacity={0.9 - i * 0.08}
        />
      ))}
      {/* 起跑线 */}
      <g transform="translate(255 300) rotate(-90)">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={i * 9} y="0" width="9" height="46" fill={i % 2 ? "#0f172a" : "#f8fafc"} opacity="0.85" />
        ))}
      </g>
    </svg>
  );
}

export default function Home() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#0b1220] text-slate-100">
      {/* 背景光晕 */}
      <div className="pointer-events-none absolute -top-40 -right-32 size-[36rem] rounded-full bg-blue-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-32 size-[32rem] rounded-full bg-violet-600/20 blur-3xl" />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-6 py-10 sm:px-10">
        {/* 品牌栏 */}
        <header className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 shadow-lg shadow-blue-500/20">
            <Flag className="size-5 text-white" />
          </span>
          <span className="text-sm font-semibold tracking-wide text-slate-200">MINI 4WD TRACK STUDIO</span>
        </header>

        {/* 英雄区 */}
        <section className="grid flex-1 items-center gap-10 py-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
              <Layers3 className="size-3.5 text-cyan-300" />
              五轨迷你四驱车赛道设计工具
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              把脑海里的赛道
              <br />
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                变成可运行的布局
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              在 2D 画布上拼接五轨赛道，一键切换到 3D 自由环绕查看立体效果，导出高清布局图片。电脑与手机浏览器都能用。
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/editor"
                className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-400 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-500/25 transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                打开赛道编辑器
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/models"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10"
              >
                浏览零件图鉴
              </Link>
            </div>
          </div>

          {/* 装饰赛道 */}
          <div className="relative hidden aspect-[4/3] rounded-3xl border border-white/10 bg-gradient-to-br from-white/5 to-transparent p-6 shadow-2xl backdrop-blur lg:block">
            <TrackArtwork />
            <span className="absolute bottom-4 left-6 text-xs text-slate-400">五轨车道 · 立体交叉 · 难点标注</span>
          </div>
        </section>

        {/* 功能卡片 */}
        <section className="grid gap-4 pb-6 sm:grid-cols-2 lg:grid-cols-4">
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-5 transition-all hover:-translate-y-1 hover:border-white/20 hover:bg-white/10"
              >
                <div className={`mb-4 grid size-10 place-items-center rounded-lg bg-gradient-to-br ${link.accent} shadow-lg`}>
                  <Icon className="size-5 text-white" />
                </div>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-100">{link.label}</h2>
                  <ArrowRight className="size-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-slate-100" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{link.description}</p>
              </Link>
            );
          })}
        </section>

        <footer className="border-t border-white/10 pt-6 text-center text-xs text-slate-500">
          迷你四驱车五轨赛道编辑器 · 本地保存，随时继续创作
        </footer>
      </div>
    </main>
  );
}
