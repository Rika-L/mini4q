import { Suspense } from "react";
import { SiteLink as Link } from "@/components/site-link";
import { notFound } from "next/navigation";
import { HeightProfile } from "@/components/gallery/height-profile";
import { PieceCanvasScene } from "@/components/gallery/piece-canvas-scene";
import { PiecePreview } from "@/components/gallery/piece-preview";
import { PieceScene } from "@/components/gallery/piece-scene";
import { Badge } from "@/components/ui/badge";
import { withBasePath } from "@/lib/base-path";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCatalog, getPieceDef } from "@/core/catalog";
import type { PieceDef } from "@/core/model/types";
import {
  categoryLabel,
  heightLabel,
  lengthLabel,
  pairingHint,
  rollLabel,
  sizeLabel,
  toneLabel,
} from "@/lib/piece-format";

/**
 * 零件目录固定，预渲染所有详情页。
 * 不声明 dynamicParams / instant：Cache Components 禁止前者，后者在桌面静态导出时不兼容。
 * params 是 URL 数据，在 Suspense 边界内读取，保持路由外壳可被即时导航共享预取。
 */
export function generateStaticParams() {
  return getCatalog(5).map((def) => ({ id: def.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = getPieceDef(id);
  return { title: def ? `${def.name} · 模型详情` : "零件未找到" };
}

type Params = { params: Promise<{ id: string }> };

export default function PieceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  // 外壳只放不依赖路由参数的部分，让所有详情链接共享同一份预取外壳；
  // 依赖 id 的内容在 Suspense 内流式加载。
  return (
    <main className="mx-auto max-w-6xl px-4 pt-6 pb-8">
      <Suspense fallback={<p className="mt-5 text-sm text-muted-foreground">正在加载零件详情…</p>}>
        <PieceDetail params={params} />
      </Suspense>
    </main>
  );
}

async function PieceDetail({ params }: Params) {
  const { id } = await params;
  const def = getPieceDef(id);
  if (!def) notFound();

  const hint = pairingHint(def);
  const roll = rollLabel(def);

  return (
    <>
      <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{def.name}</h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground">{def.id}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={def.source === "spec" ? "default" : "secondary"}>
            {def.source === "spec" ? "规范数据" : "待校准"}
          </Badge>
          {def.challenge && <Badge variant="secondary">难点模块</Badge>}
        </div>
      </header>

      <section className="mt-6 grid gap-4 lg:grid-cols-3" aria-label="零件模型">
        <div className="overflow-hidden rounded-lg border">
          <div className="flex items-center justify-between border-b bg-card px-4 py-2.5 text-sm font-medium">
            <span>2D 平面图</span>
            <span className="text-xs font-normal text-muted-foreground">编辑器画布同款渲染</span>
          </div>
          <div className="relative h-72 bg-slate-50 sm:h-80">
            <PiecePreview defId={def.id} view="2d" />
          </div>
        </div>
        <div className="overflow-hidden rounded-lg border">
          <div className="flex items-center justify-between border-b bg-card px-4 py-2.5 text-sm font-medium">
            <span>3D 立体模型</span>
            <span className="text-xs font-normal text-muted-foreground">江门画法同源 · 可自由环绕</span>
          </div>
          <div className="relative h-72 bg-[#101B2B] sm:h-80">
            <PieceScene defId={def.id} />
          </div>
        </div>
        {def.id === "musasabi-changer" ? (
          <div className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between border-b bg-card px-4 py-2.5 text-sm font-medium">
              <span>飞鼠换道器 · 跳跃换道说明</span>
              <span className="text-xs font-normal text-muted-foreground">日本杯自制赛段</span>
            </div>
            <div className="flex h-72 flex-col justify-center gap-3 bg-[#101B2B] px-5 text-sm leading-relaxed text-slate-200 sm:h-80">
              <p className="text-base font-semibold text-amber-300">断桥起跳 · 空中换道</p>
              <p>按田宫官方俯视图与立体图逐像素还原：长度等于 3 个标准直道块（360 cm）。两段坡道同向斜跨、中间错位断开，赛车从起跳段末端腾空飞越，落到上方车道完成换道。高度剖面双端起伏（起跳抬升、落地回落），坡道低矮且不使用可见支撑，其余车道平地通过。</p>
              <p className="text-slate-400">长 360 cm（3 标准块）· 坡顶约 100 mm · 速度窗口窄，过快飞过头、过慢掉坑。</p>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <div className="flex items-center justify-between border-b bg-card px-4 py-2.5 text-sm font-medium">
              <span>江门四驱联盟画法 Canvas</span>
              <span className="text-xs font-normal text-muted-foreground">编辑器同款画法</span>
            </div>
            <div className="relative h-72 bg-[#101B2B] sm:h-80">
              <PieceCanvasScene defId={def.id} />
            </div>
          </div>
        )}
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="mb-3 text-lg font-semibold">规格参数</h2>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3">
            <Fact label="类别" value={categoryLabel(def.category)} />
            <Fact label="家族" value={toneLabel(def.tone)} />
            <Fact label="路径" value={pathLabel(def)} />
            <Fact label="占地尺寸" value={sizeLabel(def)} />
            <Fact label="中心线长度" value={lengthLabel(def)} />
            <Fact label="官方圈长" value={`${def.lapLength} m`} />
            <Fact label="高度剖面" value={heightLabel(def)} />
            <Fact label="横坡" value={roll ?? "无"} />
            <Fact label="圈长来源" value={def.source === "spec" ? "规范值" : "按中心线估算"} />
          </dl>

          <h2 className="mb-3 mt-6 text-lg font-semibold">高度剖面</h2>
          <HeightProfile def={def} />
        </div>

        <div>
          <h2 className="mb-3 text-lg font-semibold">使用说明</h2>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">零件备注</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              {hint && (
                <p className="rounded-md bg-muted p-3 text-foreground">
                  <span className="font-medium">搭配提示：</span>
                  {hint}
                </p>
              )}
              <p>{def.note ?? "来自 Mini4WD Online Track Editor 零件规范，可直接按规范尺寸使用。"}</p>
              {def.source === "estimate" && (
                <p>规范站点没有这个零件的精确几何，当前模型按名称和同类零件估算，拿到实物或实测数据后可以校准。</p>
              )}
              <p>江门四驱联盟画法 Canvas 按赛道数据库尺寸绘制，不放大高度；3D 立体模型由同一份场景数据生成，可拖动环绕查看细节。</p>
            </CardContent>
          </Card>
          <Button nativeButton={false} render={<Link href={withBasePath("/editor")} />} className="mt-4 w-full">
            在编辑器中使用
          </Button>
        </div>
      </section>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function pathLabel(def: PieceDef): string {
  switch (def.path.kind) {
    case "line":
      return "直线";
    case "arc":
      return `圆弧 ${def.path.angle}° / R${def.path.radius}`;
    case "s":
      return `S 形横移 ${def.path.shift} cm`;
    case "bezier":
      return `端口位移 ${def.path.out.x} / ${def.path.out.y} cm，转角 ${def.path.turn}°`;
  }
}
