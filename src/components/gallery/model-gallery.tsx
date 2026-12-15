"use client";

import { SiteLink as Link } from "@/components/site-link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { PieceDef } from "@/core/model/types";
import { withBasePath } from "@/lib/base-path";
import { categoryLabel, heightRollLabel, lengthLabel, sizeLabel, toneLabel } from "@/lib/piece-format";
import { PieceJiangmenCanvas } from "./piece-jiangmen-canvas";
import { PiecePreview } from "./piece-preview";
import { PieceVisualThumbnail } from "./piece-visual-thumbnail";

type Filter = "all" | PieceDef["category"];

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "straight", label: "直道" },
  { value: "corner", label: "弯道" },
  { value: "challenge", label: "难点" },
];

/** 零件模型图鉴：每个零件同时平铺 2D 平面图和 3D 立体图，点击进入详情 */
export function ModelGallery({ defs }: { defs: PieceDef[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  // 搜索文本只依赖目录，预生成一次；输入时只需对每项做一次 includes。
  const searchIndex = useMemo(
    () => new Map(defs.map((def) => [def.id, `${def.name} ${def.id} ${toneLabel(def.tone)}`.toLowerCase()])),
    [defs],
  );

  // 分类计数只依赖目录；搜索框每次按键都会重渲染，避免每项都重新 filter 整个列表。
  const filterCounts = useMemo(() => {
    const defCount = defs.length;
    const counts: Record<Filter, number> = { all: defCount, straight: 0, corner: 0, challenge: 0 };
    for (let defIndex = 0; defIndex < defCount; defIndex++) {
      const def = defs[defIndex]!;
      if (def.category in counts) counts[def.category]++;
    }
    return counts;
  }, [defs]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return defs.filter((def) => {
      if (filter !== "all" && def.category !== filter) return false;
      if (!needle) return true;
      return searchIndex.get(def.id)!.includes(needle);
    });
  }, [defs, filter, query, searchIndex]);

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" aria-label="按类别筛选">
          {FILTERS.map((item) => {
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  filter === item.value ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted"
                }`}
              >
                {item.label} <span className="opacity-60">{filterCounts[item.value]}</span>
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索零件名称"
          aria-label="搜索零件名称"
          className="h-9 w-full rounded-md border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring sm:w-56"
        />
      </div>

      <p className="mb-3 text-xs text-muted-foreground">
        显示 {shown.length} / {defs.length} 个零件 · 点击卡片查看放大模型与参数
      </p>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed py-16 text-center text-sm text-muted-foreground">没有匹配的零件</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((def) => {
            const features = heightRollLabel(def, " · ");
            return (
              <Link
                key={def.id}
                href={withBasePath(`/models/${def.id}`)}
                className="group overflow-hidden rounded-lg border bg-card transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="grid grid-cols-2 divide-x divide-border border-b bg-slate-100 sm:grid-cols-3">
                  <div className="relative h-28">
                    <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      2D 平面
                    </span>
                    <PiecePreview defId={def.id} view="2d" />
                  </div>
                  <div className="relative h-28">
                    <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      江门四驱联盟
                    </span>
                    <PieceJiangmenCanvas defId={def.id} />
                  </div>
                  <div className="relative col-span-2 h-28 border-t sm:col-span-1 sm:border-t-0">
                    <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      3D 同源
                    </span>
                    <PieceVisualThumbnail defId={def.id} />
                  </div>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-medium">{def.name}</h2>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{def.id}</p>
                    </div>
                    <Badge variant={def.source === "spec" ? "default" : "secondary"} className="shrink-0">
                      {def.source === "spec" ? "规范" : "待校准"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge variant="outline">{categoryLabel(def.category)}</Badge>
                    <Badge variant="outline">{toneLabel(def.tone)}</Badge>
                    {def.challenge && <Badge variant="secondary">难点</Badge>}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">占地</dt>
                      <dd className="tabular-nums">{sizeLabel(def)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">中心线</dt>
                      <dd className="tabular-nums">{lengthLabel(def)}</dd>
                    </div>
                    <div className="col-span-2 truncate">
                      <dt className="inline text-muted-foreground">特征：</dt>
                      <dd className="inline">{features}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
                    查看模型详情 →
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
