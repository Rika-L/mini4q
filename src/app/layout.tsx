import type { Metadata } from "next";
import "./globals.css";
import { Figtree, League_Spartan } from "next/font/google";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";
import { SiteHeader } from "@/components/site-header";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "600"] });
const league = League_Spartan({ subsets: ["latin"], variable: "--font-display", weight: "700" });

export const metadata: Metadata = {
  title: {
    default: "迷你四驱车五轨赛道编辑器",
    template: "%s · 迷你四驱车五轨赛道编辑器",
  },
  description: "网页版迷你四驱车赛道设计师：2D 编辑、3D 预览、保存图片，支持手机浏览器。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={cn("font-sans", figtree.variable, league.variable)}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
      <SiteHeader />
      {children}
      <Toaster position="top-center" />
    </body>
    </html>
  );
}
