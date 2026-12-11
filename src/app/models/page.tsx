import { ModelGallery } from "@/components/gallery/model-gallery";
import { getCatalog } from "@/core/catalog";

export const metadata = {
  title: "零件模型图鉴",
};

export default function ModelsPage() {
  const defs = getCatalog(5);

  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">零件模型图鉴</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          每个五轨零件的 2D 平面图与江门四驱联盟画法并排展示，并附一张同源的静态 3D 缩略图；列表均为 Canvas 2D 绘制，不启用 WebGL。点击进入详情可自由环绕 three.js 模型，查看放大画法、参数与高度剖面。
        </p>
      </header>
      <ModelGallery defs={defs} />
    </main>
  );
}
