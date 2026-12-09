import Link from "next/link";

/**
 * 首页：工程手册扉页式的克制版面。
 * 米白纸面、墨黑文字、单一朱红强调色；视觉锚点是一张真实的五轨赛道俯视线稿。
 */

/** 赛道俯视线稿：五条平行轨道绕一个回头弯，配起跑线与刻度，像工程图纸 */
function TrackDrawing() {
  const lanes = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 640 440" className="h-full w-full" role="img" aria-label="五轨赛道线稿">
      <defs>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e8e4dc" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="640" height="440" fill="url(#grid)" />
      {/* 五条轨道：每条从左侧进入，绕右侧半圆后从左侧返回，形成双层五轨 */}
      {lanes.map((i) => {
        // 外圈五轨在上半部向右行进，下半部返回；半径随车道递增
        const radius = 44 + i * 26;
        const y = 224 - radius;
        const backY = 224 + radius;
        return (
          <path
            key={i}
            d={`M 40 ${y} L 400 ${y} A ${radius} ${radius} 0 0 1 400 ${backY} L 40 ${backY}`}
            fill="none"
            stroke="#1c1917"
            strokeWidth="1.6"
            opacity={0.85}
          />
        );
      })}
      {/* 起跑线：横跨上下两层五轨 */}
      <g transform="translate(150 76)">
        {lanes.map((i) => (
          <g key={i}>
            <rect x={i * 26} y={104 - i * 26} width="26" height="10" fill="#c0392b" opacity={i % 2 ? 0.15 : 0.85} />
            <rect x={i * 26} y={192 + i * 26} width="26" height="10" fill="#c0392b" opacity={i % 2 ? 0.15 : 0.85} />
          </g>
        ))}
      </g>
      {/* 标注 */}
      <g fill="#57534e" fontSize="11" fontFamily="ui-monospace, monospace">
        <text x="40" y="72">START / FINISH</text>
        <text x="470" y="250">180° HAIRPIN</text>
        <text x="40" y="410">5 LANES · 115 mm</text>
        <text x="470" y="410">SCALE 1:100</text>
      </g>
      <line x1="470" y1="256" x2="520" y2="256" stroke="#c0392b" strokeWidth="1.2" />
      <circle cx="400" cy="224" r="3" fill="#c0392b" />
    </svg>
  );
}

const capabilities = [
  { label: "2D 拼接", detail: "顺序对接与自由摆放，端口吸附、头头尾尾都能接。" },
  { label: "3D 环绕", detail: "自由旋转查看立体交叉、坡道与彩虹换道器。" },
  { label: "导出图片", detail: "带标注与统计的高清布局图，保存到本地或分享。" },
];

const resources = [
  { href: "/catalog", label: "零件规范", detail: "45 个五轨模块的尺寸、圈长与数据来源" },
  { href: "/models", label: "零件模型图鉴", detail: "逐个查看 2D 平面图与 3D 建模" },
  { href: "/progress", label: "开发进度", detail: "已完成的步骤与后续计划" },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-[#faf9f6] text-[#1c1917]">
      <div className="mx-auto max-w-6xl px-6 sm:px-10">
        {/* 页眉 */}
        <header className="flex items-baseline justify-between border-b border-[#1c1917]/15 py-5">
          <span className="text-sm font-semibold tracking-tight">迷你四驱车五轨赛道编辑器</span>
          <span className="font-mono text-[11px] text-[#78716c]">TRACK STUDIO / v1</span>
        </header>

        {/* 主视觉 */}
        <section className="grid items-center gap-10 py-14 lg:grid-cols-[0.9fr_1.1fr] lg:py-20">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#c0392b]">五轨 · 1/100 比例</p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl">
              在画布上拼接赛道，
              <br />
              在 3D 里检查它。
            </h1>
            <p className="mt-6 max-w-md text-[15px] leading-7 text-[#57534e]">
              从起点开始一段段接上直道、弯道与难点件。成环后切换到立体视图，确认坡道高度与交叉关系，再导出布局图。
            </p>
            <div className="mt-9 flex items-center gap-6">
              <Link
                href="/editor"
                className="group inline-flex items-center gap-2 border-b-2 border-[#c0392b] pb-1 text-base font-semibold text-[#1c1917] transition-colors hover:text-[#c0392b]"
              >
                打开赛道编辑器
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
              <span className="text-xs text-[#78716c]">自动保存在本机浏览器</span>
            </div>
          </div>

          <div className="border border-[#1c1917]/15 bg-white p-3 sm:p-5">
            <TrackDrawing />
            <div className="mt-2 flex justify-between border-t border-[#1c1917]/10 pt-2 font-mono text-[10px] text-[#78716c]">
              <span>FIG. 1 — 回头弯赛道</span>
              <span>昆仑数据库 V2</span>
            </div>
          </div>
        </section>

        {/* 能力：分割线列表，不用卡片 */}
        <section className="border-t border-[#1c1917]/15 py-10">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#78716c]">能做什么</h2>
          <dl className="mt-5 grid gap-x-12 gap-y-6 sm:grid-cols-3">
            {capabilities.map((item, i) => (
              <div key={item.label} className="border-l border-[#1c1917]/15 pl-4">
                <dt className="text-sm font-semibold">
                  <span className="mr-2 font-mono text-[11px] text-[#c0392b]">0{i + 1}</span>
                  {item.label}
                </dt>
                <dd className="mt-2 text-[13px] leading-6 text-[#57534e]">{item.detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 资料入口 */}
        <section className="border-t border-[#1c1917]/15 py-10">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#78716c]">资料</h2>
          <ul className="mt-4 divide-y divide-[#1c1917]/10">
            {resources.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="group flex items-baseline justify-between gap-6 py-3.5">
                  <span className="text-sm font-medium group-hover:text-[#c0392b]">{item.label}</span>
                  <span className="flex-1 text-[13px] text-[#78716c]">{item.detail}</span>
                  <span className="text-[#a8a29e] transition-transform group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <footer className="flex justify-between border-t border-[#1c1917]/15 py-6 font-mono text-[11px] text-[#78716c]">
          <span>迷你四驱车五轨赛道编辑器</span>
          <span>本地存储 · 无需账号</span>
        </footer>
      </div>
    </main>
  );
}
