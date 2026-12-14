import type { NextConfig } from "next";

// 桌面端通过 BUILD_TARGET=desktop 走静态导出，Web 开发保留原有服务端渲染能力。
// GitHub Pages 项目站点挂在 /mini4q 子路径下，用 PAGES_BUILD 标记构建。
const isDesktopBuild = process.env.BUILD_TARGET === "desktop";
const isPagesBuild = process.env.PAGES_BUILD === "1";
const basePath = isPagesBuild ? "/mini4q" : "";

const nextConfig: NextConfig = {
  // 允许局域网 IP 与本机回环访问开发服务器；E2E 门禁通过 127.0.0.1 连接，
  // 未列入时 Next.js 会拦截跨源 HMR 请求并阻止客户端模块加载。
  allowedDevOrigins: ["192.168.1.115", "127.0.0.1"],
  // 仅 GitHub Pages 构建启用；桌面端和本地开发保持根路径。
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  // Next.js 16 的 Cache Components / Partial Prefetching 依赖请求期服务端，
  // 官方明确不支持与 output: "export" 同用，静态构建必须关闭。
  output: isDesktopBuild || isPagesBuild ? "export" : undefined,
  cacheComponents: !isDesktopBuild && !isPagesBuild,
  partialPrefetching: !isDesktopBuild && !isPagesBuild,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
