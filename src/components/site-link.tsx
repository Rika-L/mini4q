import type { ComponentProps } from "react";

/**
 * 站内链接用普通 <a>，走整页导航。
 *
 * 桌面端把 Next 静态导出嵌入 Tauri / Electron 的自定义协议里，没有服务端提供
 * RSC 数据。`next/link` 的客户端导航会去请求 `/xxx?_rsc=...`，静态文件里没有
 * 这个响应，导航会静默失败——表现就是「按钮点不动，页面不变」。
 * 普通 <a> 直接让 WebView 加载 `/xxx.html`（Tauri 会按 .html 回退），可靠且
 * 对静态托管同样成立。
 */
export function SiteLink(props: ComponentProps<"a">) {
  return <a {...props} />;
}
