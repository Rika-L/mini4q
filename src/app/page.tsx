import { SiteLink as Link } from "@/components/site-link";
import { withBasePath } from "@/lib/base-path";
import Image from "next/image";
import { HomeTrackDemo } from "./home-track-demo";
import { HomeReveal } from "./home-reveal";

/**
 * 首页：把「江门四驱联盟」作为产品品牌放到最前，文案只讲编辑器本身能做什么。
 * 白底、墨黑、signal red 仅作印刷套色；真实编辑器片段作为视觉主体。
 * 动效围绕「赛道正在被拼出来」展开：标题逐行揭示、赛道逐段生长、交互有光效。
 */

const highlights = [
  { title: "自由拼接", text: "直道、弯道、坡道、换道器任意摆放，端口靠近即自动接续，支持多起点与整段自由拖动。" },
  { title: "即时检查", text: "实时校验成环、接缝与高度，切到 3D 环绕就能看清立交、落差和难点件的立体结构。" },
  { title: "保存与导出", text: "赛道自动存到本机浏览器，随时读取；一键导出带难度标注和统计信息的布局图。" },
];

const resources = [
  { href: "/editor", label: "开始拼赛道", value: "2D / 3D / Canvas" },
  { href: "/models", label: "零件模型图鉴", value: "46 个五轨零件" },
  { href: "/catalog", label: "零件规范", value: "尺寸与数据来源" },
  { href: "/progress", label: "开发进度", value: "更新日志" },
  { href: "/simulator", label: "3D 小车模拟", value: "111 默认赛道" },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-white text-[#0a0a0a]" style={{ fontFamily: "var(--font-sans), sans-serif" }}>
      <div className="relative mx-auto max-w-[1440px] px-6 sm:px-10"><div className="hero-grid pointer-events-none absolute inset-0 -z-10" />
        <section className="relative grid gap-10 pt-14 pb-16 lg:grid-cols-[minmax(280px,5fr)_7fr] lg:items-start lg:gap-8 lg:pt-20">
          <div className="hero-copy">
            <h1 className="hero-title text-[clamp(2.6rem,5vw,4.75rem)] font-bold tracking-[-0.04em]" aria-label="江门四驱联盟">
              <span className="title-mask"><span>江门四驱</span></span>
              <span className="title-mask"><span>联盟</span></span>
            </h1>
            <div className="title-underline mt-3 h-[3px] w-24 bg-[#d92b21]" />
            <p className="mt-4 text-[clamp(1.25rem,2vw,1.6rem)] font-semibold leading-snug">
              五轨赛道编辑器
            </p>
            <p className="mt-7 max-w-[40ch] text-[18px] leading-[1.5] text-[#6b6b6b]">
              从起点开始把直道、弯道和难点件一段段接起来，自动接续与成环校验随时帮你看有没有接好；成环后切到 3D 环绕检查，再导出一张带标注的布局图。
            </p>
            <Link
              href={withBasePath("/editor")}
              className="cta-glow mt-9 inline-flex items-center bg-[#d92b21] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#0a0a0a]"
              style={{ borderRadius: 2 }}
            >
              <span>打开编辑器</span><span className="ml-2">→</span>
            </Link>
            <Link
              href={withBasePath("/simulator")}
              className="mt-3 inline-flex items-center border border-[#0a0a0a] px-5 py-3 text-[15px] font-semibold transition-colors hover:bg-[#0a0a0a] hover:text-white"
              style={{ borderRadius: 2 }}
            >
              看 3D 小车模拟 <span className="ml-2">→</span>
            </Link>
          </div>

          <div className="hero-stage relative">
            <div className="stage-scan" /><div className="hero-stage-accent absolute inset-x-0 bottom-0 bg-[#d92b21]" style={{ top: 24, left: -12 }} />
            <div className="relative">
              <HomeTrackDemo />
            </div>
          </div>
        </section>

        <HomeReveal>
          <section className="pt-24">
            <h2 data-reveal className="wipe-in font-display text-[clamp(1.75rem,3vw,2.5rem)] tracking-[-0.03em]">
              这头编辑器能做什么
            </h2>
            <div className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-12">
              {highlights.map((item, index) => (
                <div key={item.title} data-reveal style={{ animationDelay: `${index * 110}ms` }}>
                  <h3 className="font-display text-[22px]">{item.title}</h3>
                  <p className="mt-3 max-w-[32ch] text-[16px] leading-7 text-[#6b6b6b]">{item.text}</p>
                </div>
              ))}
            </div>
          </section>
        </HomeReveal>

        <HomeReveal>
          <section className="relative mt-16 h-[280px] overflow-hidden bg-[#0a0a0a] sm:h-[360px]">
            <Image
              src={withBasePath("/images/structure-1.jpg")}
              alt="钢桁架结构的曲线屋顶"
              width={1600}
              height={900}
              loading="eager"
              unoptimized
              className="ambient-zoom h-full w-full object-cover opacity-70"
            />
            <div className="absolute inset-0 flex items-end p-8 sm:p-12">
              <p data-reveal className="font-display max-w-[20ch] text-[clamp(1.5rem,3vw,2.5rem)] leading-tight text-white">
                成环了吗？切到 3D 绕一圈就知道。
              </p>
            </div>
          </section>
        </HomeReveal>

        <HomeReveal>
          <section className="pt-24">
            <h2 data-reveal className="wipe-in font-display text-[24px] tracking-[-0.02em]">入口与资料</h2>
            <ul className="mt-5 max-w-[560px]">
              {resources.map((item, index) => (
                <li key={item.href} data-reveal className="py-2.5" style={{ animationDelay: `${index * 80}ms` }}>
                  <Link href={withBasePath(item.href)} className="group flex items-baseline justify-between gap-4">
                    <span className="text-[16px] transition-colors group-hover:text-[#d92b21]">{item.label}</span>
                    <span className="text-[14px] text-[#6b6b6b] transition-transform group-hover:translate-x-1">{item.value} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </HomeReveal>

        <HomeReveal>
          <section className="pt-28 pb-28">
            <p data-reveal className="font-display text-[clamp(1.75rem,4vw,3rem)] leading-tight tracking-[-0.03em]">
              打开编辑器，开始拼你的赛道。
            </p>
            <Link href={withBasePath("/editor")} className="mt-5 inline-block text-[16px] font-semibold text-[#d92b21] hover:underline">
              进入赛道编辑器 →
            </Link>
          </section>
        </HomeReveal>

        <footer className="grid gap-1 pb-8 text-[14px] text-[#6b6b6b] sm:grid-cols-3">
          <span>江门四驱联盟 · 五轨赛道编辑器</span>
          <span className="sm:text-center">本地保存 · 无需账号</span>
          <span className="sm:text-right">2026</span>
        </footer>
      </div>
    </main>
  );
}
