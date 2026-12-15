import { SiteLink as Link } from "@/components/site-link";
import { getCatalog } from "@/core/catalog";
import { Button } from "@/components/ui/button";
import { FIVE_LANE_WIDTH, LANE_PITCH, SLOPE_RISE } from "@/core/catalog/five-lane";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { withBasePath } from "@/lib/base-path";
import { categoryLabel, heightLabel, lengthLabel, rollLabel, sizeLabel } from "@/lib/piece-format";

export const metadata = {
  title: "零件规范",
};

export default function CatalogPage() {
  const catalog = getCatalog(5);
  const specCount = catalog.filter((def) => def.source === "spec").length;
  const catalogCount = catalog.length;
  const estimateCount = catalogCount - specCount;

  const categories = ["straight", "corner", "challenge"] as const;
  const piecesByCategory = new Map<(typeof categories)[number], ReturnType<typeof getCatalog>>();
  for (let categoryIndex = 0; categoryIndex < categories.length; categoryIndex++) piecesByCategory.set(categories[categoryIndex]!, []);
  for (let defIndex = 0; defIndex < catalogCount; defIndex++) {
    const def = catalog[defIndex]!;
    const pieces = piecesByCategory.get(def.category as (typeof categories)[number]);
    if (pieces) pieces.push(def);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">五轨零件规范</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            尺寸与高度剖面依据昆仑四驱「赛道数据库正式版 V2」；昆仑未给出的剖面按单峰近似，标注为「待校准」。
          </p>
        </div>
        <Button variant="outline" nativeButton={false} render={<Link href={withBasePath("/models")} />}>
          查看零件模型图鉴
        </Button>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="规范要点">
        <Fact label="单条车道宽度" value="115 mm" />
        <Fact label="五轨总宽" value={`${FIVE_LANE_WIDTH} cm`} />
        <Fact label="车道中心间距" value={`${LANE_PITCH} cm`} />
        <Fact label="坡道高差" value={`${SLOPE_RISE} mm（暂定）`} />
      </section>

      <section className="mb-6 grid grid-cols-3 gap-3" aria-label="目录统计">
        <Stat label="模块总数" value={catalog.length} />
        <Stat label="来自规范" value={specCount} />
        <Stat label="待校准" value={estimateCount} />
      </section>

      <Tabs defaultValue="straight">
        <TabsList>
          {categories.map((category) => (
            <TabsTrigger key={category} value={category}>
              {categoryLabel(category)}（{piecesByCategory.get(category)!.length}）
            </TabsTrigger>
          ))}
        </TabsList>
        {categories.map((category) => (
          <TabsContent key={category} value={category}>
            <PieceTable pieces={piecesByCategory.get(category)!} />
          </TabsContent>
        ))}
      </Tabs>
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Card className="py-4">
      <CardContent className="px-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="py-4">
      <CardContent className="px-4">
        <div className="text-3xl font-semibold tabular-nums">{value}</div>
        <div className="mt-1 text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  );
}

function PieceTable({ pieces }: { pieces: ReturnType<typeof getCatalog> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">共 {pieces.length} 个模块</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead>占地尺寸</TableHead>
              <TableHead>中心线长度</TableHead>
              <TableHead>官方圈长</TableHead>
              <TableHead>高度与横坡</TableHead>
              <TableHead>来源</TableHead>
              <TableHead className="hidden md:table-cell">备注</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pieces.map((def) => {
              const features = [heightLabel(def), rollLabel(def)].filter(Boolean).join("，");
              return (
                <TableRow key={def.id}>
                  <TableCell className="font-medium whitespace-nowrap">{def.name}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{sizeLabel(def)}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{lengthLabel(def)}</TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">{def.lapLength} m</TableCell>
                  <TableCell className="whitespace-nowrap">{features}</TableCell>
                  <TableCell>
                    <Badge variant={def.source === "spec" ? "default" : "secondary"}>
                      {def.source === "spec" ? "规范" : "待校准"}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{def.note ?? "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
