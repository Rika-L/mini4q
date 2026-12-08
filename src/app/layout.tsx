import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: {
    default: "迷你四驱车五轨赛道编辑器",
    template: "%s · 迷你四驱车五轨赛道编辑器",
  },
  description: "网页版迷你四驱车赛道设计师：2D 编辑、3D 预览、保存图片，支持手机浏览器。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={cn("font-sans", geist.variable)}>
      <body className="min-h-dvh bg-background text-foreground antialiased">{children}
      <Toaster position="top-center" />
    </body>
    </html>
  );
}
