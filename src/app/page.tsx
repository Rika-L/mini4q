import { SiteLink as Link } from "@/components/site-link";
import { withBasePath } from "@/lib/base-path";
import Image from "next/image";
import { HomeTrackDemo } from "./home-track-demo";

/**
 * 首页：以江门四驱联盟的官方画法内核为产品核心。
 * 白底、墨黑、signal red 仅作印刷套色；真实编辑器片段作为视觉主体。
 */

const highlights = [
  { title: "官方画法内核", text: "2D / Canvas / 3D 统一使用江门四驱联盟画法，逐车道足迹与高度配色和原版一致。" },
  { title: "46 个零件同源", text: "零件尺寸、端口位移、高度剖面来自同一份赛道数据库，三视图零误差。" },
  { title: "可自由环绕检查", text: "从起点拼到成环，再切到 3D 环绕查看立交、坡道与换道器翻顶结构。" },
];

const resources = [
  { href: "/editor", label: "打开赛道编辑器", value: "2D / 3D / Canvas" },
  { href: "/models", label: "零件模型图鉴", value: "46 个五轨零件" },
  { href: "/catalog", label: "零件规范", value: "尺寸与数据来源" },
  { href: "/progress", label: "开发进度", value: "更新日志" },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-white text-[#0a0a0a]" style={{ fontFamily: "var(--font-sans), sans-serif" }}>
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10">
        <section className="relative grid gap-10 pt-14 pb-16 lg:grid-cols-[minmax(280px,5fr)_7fr] lg:items-start lg:gap-8 lg:pt-20">
          <div className="hero-copy">
            <p className="mb-4 text-[13px] font-semibold tracking-[0.14em] text-[#d92b21]">江门四驱联盟 · 官方画法内核</p>
            <h1 className="font-display max-w-[13ch] text-[clamp(2.6rem,5vw,4.75rem)] leading-[0.94] tracking-[-0.04em]">
              五轨赛道，<br />照江门画法拼。
            </h1>
            <p className="mt-7 max-w-[40ch] text-[18px] leading-[1.5] text-[#6b6b6b]">
              46 个零件的尺寸、足迹与高度配色全部同源。从起点开始一段段接上直道、弯道和难点件，成环后切到 3D 环绕检查，再导出布局图。
            </p>
            <Link
              href={withBasePath("/editor")}
              className="mt-9 inline-flex items-center bg-[#d92b21] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#0a0a0a]"
              style={{ borderRadius: 2 }}
            >
              打开编辑器 <span className="ml-2">→</span>
            </Link>
          </div>

          <div className="hero-stage relative">
            <div className="absolute inset-x-0 bottom-0 bg-[#d92b21]" style={{ top: 24, left: -12 }} />
            <div className="relative">
              <HomeTrackDemo />
            </div>
          </div>
        </section>

        <section className="reveal pt-24">
          <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] tracking-[-0.03em]">
            为什么用江门内核
          </h2>
          <div className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-12">
            {highlights.map((item) => (
              <div key={item.title}>
                <h3 className="font-display text-[22px]">{item.title}</h3>
                <p className="mt-3 max-w-[32ch] text-[16px] leading-7 text-[#6b6b6b]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="reveal relative mt-16 h-[280px] overflow-hidden bg-[#0a0a0a] sm:h-[360px]">
          <Image
            src={withBasePath("/images/structure-1.jpg")}
            alt="钢桁架结构的曲线屋顶"
            width={1600}
            height={900}
            loading="eager"
            unoptimized
            className="h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 flex items-end p-8 sm:p-12">
            <p className="font-display max-w-[20ch] text-[clamp(1.5rem,3vw,2.5rem)] leading-tight text-white">
              照官方画法，经得起环绕检查。
            </p>
          </div>
        </section>

        <section className="reveal pt-24">
          <h2 className="font-display text-[24px] tracking-[-0.02em]">入口与资料</h2>
          <ul className="mt-5 max-w-[560px]">
            {resources.map((item) => (
              <li key={item.href} className="py-2.5">
                <Link href={withBasePath(item.href)} className="group flex items-baseline justify-between gap-4">
                  <span className="text-[16px] group-hover:text-[#d92b21]">{item.label}</span>
                  <span className="text-[14px] text-[#6b6b6b]">{item.value} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="reveal pt-28 pb-28">
          <p className="font-display text-[clamp(1.75rem,4vw,3rem)] leading-tight tracking-[-0.03em]">
            打开编辑器，从江门画法开始。
          </p>
          <Link href={withBasePath("/editor")} className="mt-5 inline-block text-[16px] font-semibold text-[#d92b21] hover:underline">
            进入赛道编辑器 →
          </Link>
        </section>

        <footer className="grid gap-1 pb-8 text-[14px] text-[#6b6b6b] sm:grid-cols-3">
          <span>江门四驱联盟画法内核 · 迷你四驱车五轨赛道编辑器</span>
          <span className="sm:text-center">本地保存 · 无需账号</span>
          <span className="sm:text-right">2026</span>
        </footer>
      </div>
    </main>
  );
}
