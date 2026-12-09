import type { NextConfig } from "next";

// 桌面端通过 BUILD_TARGET=desktop 走静态导出，Web 开发保持原有服务渲染能力。
const isDesktopBuild = process.env.BUILD_TARGET === "desktop";

const nextConfig: NextConfig = {
  /* config options here */
  // 允许局域网 IP 访问开发服务器，否则 Next.js 会拦截 /_next/hmr 跨域请求，
  // 导致客户端 hydrate 失败、图鉴页 Canvas 保持空白。只写主机名，不带协议和端口。
  allowedDevOrigins: ["192.168.1.115"],
  // Next.js 16 的 Cache Components / Partial Prefetching 依赖请求期服务，
  // 官方明确不支持与 output: "export" 同用，桌面构建必须关闭。
  output: isDesktopBuild ? "export" : undefined,
  cacheComponents: !isDesktopBuild,
  partialPrefetching: !isDesktopBuild,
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
