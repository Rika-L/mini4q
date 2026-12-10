import { SiteLink as Link } from "@/components/site-link";
import { notFound } from "next/navigation";
import { HeightProfile } from "@/components/gallery/height-profile";
import { PieceCanvasScene } from "@/components/gallery/piece-canvas-scene";
import { PiecePreview } from "@/components/gallery/piece-preview";
import { Badge } from "@/components/ui/badge";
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

/** 详情页按路由参数读取固定目录，不参与即时导航的静态外壳优化 */
export const instant = false;

/** 零件目录是固定的，预渲染所有详情页，避免运行时读取路由参数 */
export function generateStaticParams() {
  return getCatalog(5).map((def) => ({ id: def.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = getPieceDef(id);
  return { title: def ? `${def.name} · 模型详情` : "零件未找到" };
}

export default async function PieceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = getPieceDef(id);
  if (!def) notFound();

  const hint = pairingHint(def);
  const roll = rollLabel(def);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/models" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
        ← 返回零件图鉴
      </Link>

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
            <Badge variant="outline" className="text-[10px]">WIP</Badge>
          </div>
          <div className="relative grid h-72 place-items-center bg-muted/40 px-6 text-center sm:h-80">
            <div>
              <p className="text-sm font-medium">three.js 预览暂已禁用</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                模型尚未完善，图鉴页暂时只展示 2D 平面图与江门四驱联盟画法 Canvas。
              </p>
            </div>
          </div>
        </div>
        <div className="overflow-hidden rounded-lg border">
          <div className="flex items-center justify-between border-b bg-card px-4 py-2.5 text-sm font-medium">
            <span>江门四驱联盟画法 Canvas</span>
            <span className="text-xs font-normal text-muted-foreground">编辑器同款画法</span>
          </div>
          <div className="relative h-72 bg-[#101B2B] sm:h-80">
            <PieceCanvasScene defId={def.id} />
          </div>
        </div>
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
              <p>江门四驱联盟画法 Canvas 按赛道数据库尺寸绘制，不放大高度；three.js 预览完善前暂以 WIP 占位显示。</p>
            </CardContent>
          </Card>
          <Button nativeButton={false} render={<Link href="/editor" />} className="mt-4 w-full">
            在编辑器中使用
          </Button>
        </div>
      </section>
    </main>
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
