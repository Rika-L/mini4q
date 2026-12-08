import Link from "next/link";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/progress", label: "开发进度", description: "查看各开发步骤的完成情况。" },
  { href: "/catalog", label: "零件规范", description: "查看五轨零件的尺寸、圈长与来源。" },
  { href: "/models", label: "零件模型图鉴", description: "平铺查看每个零件的 2D / 3D 建模，点击进入详情。" },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">迷你四驱车五轨赛道编辑器</h1>
      <p className="mt-3 max-w-xl text-base text-muted-foreground">
        在 2D 画布上拼接五轨赛道，切换 3D 视图查看立体效果，导出布局图片。支持电脑与手机浏览器。
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="group rounded-lg border p-5 transition-colors hover:bg-muted"
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-medium">{link.label}</span>
              <span className="text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{link.description}</p>
          </Link>
        ))}
      </div>
      <div className="mt-8">
        <Button render={<Link href="/editor" />}>打开赛道编辑器</Button>
      </div>
    </main>
  );
}
