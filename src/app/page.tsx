import { SiteLink as Link } from "@/components/site-link";
import Image from "next/image";
import { HomeTrackDemo } from "./home-track-demo";

/**
 * 首页：design-taste / product-performs。
 * 让真实编辑器片段成为唯一视觉主体；白底、墨黑、signal red 仅作印刷套色偏移的色块。
 * 按 inspect 评审：无 eyebrow / 无等宽字体 / 无装饰编号 / 无分隔线 / 五档字号。
 */

const capabilities = [
  { title: "2D 拼接", text: "顺序对接或自由摆放。端口不分头尾，直道、弯道、坡道靠近即吸附。" },
  { title: "3D 检查", text: "自由环绕查看立体交叉、坡道高度与彩虹换道器的翻顶结构。" },
  { title: "3D 小车模拟", text: "Rapier 刚体物理驱动小车跑赛道，支持跟随与小车第一视角。" },
  { title: "导出与保存", text: "带标注和统计的高清布局图；赛道自动存到本机浏览器。" },
];

const resources = [
  { href: "/catalog", label: "零件规范", value: "45 个五轨模块" },
  { href: "/models", label: "零件模型图鉴", value: "2D / 3D" },
  { href: "/progress", label: "开发进度", value: "更新日志" },
];

export default function Home() {
  return (
    <main className="min-h-dvh bg-white text-[#0a0a0a]" style={{ fontFamily: "var(--font-sans), sans-serif" }}>
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10">
        {/* 导航 */}
        <nav className="flex items-center justify-between py-7 text-[15px]">
          <Link href="/editor" className="font-display font-semibold tracking-tight">
            五轨赛道编辑器
          </Link>
          <div className="flex items-center gap-7">
            <Link href="/catalog" className="hover:text-[#d92b21]">零件规范</Link>
            <Link href="/models" className="hover:text-[#d92b21]">图鉴</Link>
            <Link href="/simulator" className="hover:text-[#d92b21]">3D 模拟</Link>
            <Link href="/progress" className="hover:text-[#d92b21]">进度</Link>
          </div>
        </nav>

        {/* Hero：标题在左上，编辑器片段是主体；红色只作套色偏移露在片段左下 */}
        <section className="relative grid gap-10 pt-14 pb-16 lg:grid-cols-[minmax(280px,5fr)_7fr] lg:items-start lg:gap-8 lg:pt-24">
          <div className="hero-copy">
            <h1
              className="font-display max-w-[12ch] text-[clamp(3rem,5.2vw,5rem)] leading-[0.92] tracking-[-0.04em]"
            >
              拼出你的赛道。
            </h1>
            <p className="mt-7 max-w-[38ch] text-[18px] leading-[1.5] text-[#6b6b6b]">
              从起点开始一段段接上直道、弯道和难点件。成环后切到 3D 检查高度，再导出布局图。
            </p>
            <Link
              href="/editor"
              className="mt-9 inline-flex items-center bg-[#d92b21] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#0a0a0a]"
              style={{ borderRadius: 2 }}
            >
              打开编辑器 <span className="ml-2">→</span>
            </Link>
            <Link
              href="/simulator"
              className="mt-3 inline-flex items-center border border-[#0a0a0a] px-5 py-3 text-[15px] font-semibold transition-colors hover:bg-[#0a0a0a] hover:text-white"
              style={{ borderRadius: 2 }}
            >
              看 3D 小车模拟 <span className="ml-2">→</span>
            </Link>
          </div>

          {/* 红色套色块 + 编辑器片段：片段是主体，红色只露左缘与下缘 */}
          <div className="hero-stage relative">
            <div className="absolute inset-x-0 bottom-0 bg-[#d92b21]" style={{ top: 24, left: -12 }} />
            <div className="relative">
              <HomeTrackDemo />
            </div>
          </div>
        </section>

        {/* 能力：留白分隔，无编号无分隔线 */}
        <section className="reveal pt-24">
          <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] tracking-[-0.03em]">
            三步做完一条赛道
          </h2>
          <div className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-12">
            {capabilities.map((item) => (
              <div key={item.title}>
                <h3 className="font-display text-[22px]">{item.title}</h3>
                <p className="mt-3 max-w-[32ch] text-[16px] leading-7 text-[#6b6b6b]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 氛围带：真实结构摄影，呼应赛道的工程结构感（非产品截图） */}
        <section className="reveal relative mt-16 h-[280px] overflow-hidden bg-[#0a0a0a] sm:h-[360px]">
          <Image
            src="/images/structure-1.jpg"
            alt="钢桁架结构的曲线屋顶"
            width={1600}
            height={900}
            loading="eager"
            className="h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 flex items-end p-8 sm:p-12">
            <p className="font-display max-w-[18ch] text-[clamp(1.5rem,3vw,2.5rem)] leading-tight text-white">
              结构，要经得起环绕检查。
            </p>
          </div>
        </section>

        {/* 资料：朴素列表，无分隔线 */}
        <section className="reveal pt-24">
          <h2 className="font-display text-[24px] tracking-[-0.02em]">资料</h2>
          <ul className="mt-5 max-w-[520px]">
            {resources.map((item) => (
              <li key={item.href} className="py-2.5">
                <Link href={item.href} className="group flex items-baseline justify-between gap-4">
                  <span className="text-[16px] group-hover:text-[#d92b21]">{item.label}</span>
                  <span className="text-[14px] text-[#6b6b6b]">{item.value} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 收尾 */}
        <section className="reveal pt-28 pb-28">
          <p className="font-display text-[clamp(1.75rem,4vw,3rem)] leading-tight tracking-[-0.03em]">
            打开编辑器，从起点开始。
          </p>
          <Link href="/editor" className="mt-5 inline-block text-[16px] font-semibold text-[#d92b21] hover:underline">
            进入赛道编辑器 →
          </Link>
        </section>

        {/* 页脚 */}
        <footer className="grid gap-1 pb-8 text-[14px] text-[#6b6b6b] sm:grid-cols-3">
          <span>迷你四驱车五轨赛道编辑器</span>
          <span className="sm:text-center">本地保存 · 无需账号</span>
          <span className="sm:text-right">2026</span>
        </footer>
      </div>
    </main>
  );
}
