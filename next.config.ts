import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // 允许局域网 IP 访问开发服务器，否则 Next.js 会拦截 /_next/hmr 跨域请求，
  // 导致客户端 hydrate 失败、图鉴页 Canvas 保持空白。只写主机名，不带协议和端口。
  allowedDevOrigins: ["192.168.1.115"],
  cacheComponents: true,
  partialPrefetching: true,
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
