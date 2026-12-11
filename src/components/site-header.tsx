"use client";

import { usePathname } from "next/navigation";
import { ArrowLeft, Flag, Layers3, LibraryBig, MapPinned, House } from "lucide-react";
import { SiteLink as Link } from "@/components/site-link";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/editor", label: "编辑器", icon: Layers3 },
  { href: "/catalog", label: "零件规范", icon: MapPinned },
  { href: "/models", label: "模型图鉴", icon: LibraryBig },
  { href: "/progress", label: "开发进度", icon: Flag },
] as const;

function parentPath(pathname: string): string {
  if (pathname.startsWith("/models/")) return "/models";
  if (pathname === "/") return "/";
  return "/";
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/models") return pathname === "/models" || pathname.startsWith("/models/");
  return pathname === href;
}

/** 全局顶栏：返回键 + 品牌 + 主导航；站点链接均为普通 <a>，兼容 Tauri 静态导出。 */
export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const atHome = pathname === "/";
  const backHref = parentPath(pathname);
  const backLabel = pathname.startsWith("/models/") ? "返回模型图鉴" : "返回首页";

  return (
    <header
      data-site-header
      className="sticky top-0 z-50 flex h-14 w-full items-center border-b border-[#e7e7e7] bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80"
    >
      <div className="mx-auto flex w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          {atHome ? (
            <span className="grid size-9 place-items-center text-[#d92b21]" aria-hidden>
              <House className="size-[18px]" strokeWidth={2.2} />
            </span>
          ) : (
            <Link
              href={withBasePath(backHref)}
              aria-label={backLabel}
              title={backLabel}
              className="grid size-11 place-items-center rounded-md text-[#0a0a0a] transition-colors hover:bg-[#f5f5f5] hover:text-[#d92b21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d92b21] focus-visible:ring-offset-2"
            >
              <ArrowLeft className="size-[18px]" strokeWidth={2.2} />
            </Link>
          )}
          <Link
            href={withBasePath("/")}
            className="font-display shrink-0 text-[15px] font-bold tracking-tight text-[#0a0a0a] hover:text-[#d92b21] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d92b21] focus-visible:ring-offset-2"
          >
            江门四驱联盟 · 五轨赛道编辑器
          </Link>
        </div>

        <nav aria-label="主导航" className="ml-auto flex items-center gap-0.5 sm:gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={withBasePath(item.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-md px-2.5 text-[13px] font-semibold transition-colors sm:px-3 sm:text-[14px]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d92b21] focus-visible:ring-offset-2",
                  active
                    ? "bg-[#0a0a0a] text-white"
                    : "text-[#6b6b6b] hover:bg-[#f5f5f5] hover:text-[#0a0a0a]",
                )}
              >
                <Icon className="size-[16px] shrink-0" strokeWidth={2} aria-hidden />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
