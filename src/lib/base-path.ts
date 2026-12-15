/**
 * GitHub Pages 项目站点会把应用挂在 /mini4q 子路径下。
 * next/link 会自动应用 basePath，但站内普通 <a> 和原生 <img src> 不会，
 * 因此统一用这个 helper 给根相对路径补前缀。
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

/**
 * 给站内根相对路径补上部署子路径；外部链接和已经是子路径的地址原样返回。
 *
 * Pages 构建是静态导出，产物是 `/editor.html` 这样的文件；GitHub Pages 不会
 * 自动把无扩展名路径解析到对应 HTML，因此站内链接必须带 `.html`。
 * 本地开发和桌面端静态导出仍用无扩展名路径：开发服务器能正常路由，桌面端
 * WebView 的协议处理器也会自动回退到 `.html`。
 */
export function withBasePath(path: string): string {
  if (!path.startsWith("/")) return path;

  const pathnameEnd = path.search(/[?#]/);
  const pathname = pathnameEnd === -1 ? path : path.slice(0, pathnameEnd);
  const suffix = pathnameEnd === -1 ? "" : path.slice(pathnameEnd);
  const withoutBase = BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))
    ? path.slice(BASE_PATH.length) || "/"
    : path;

  if (!BASE_PATH) return path;
  const withoutBasePathname = withoutBase === path ? pathname : withoutBase;
  const withoutBaseSuffix = withoutBase === path ? suffix : "";
  return `${BASE_PATH}${withHtmlExtension(withoutBasePathname + withoutBaseSuffix)}`;
}

function isPagePath(path: string): boolean {
  if (path === "/") return true;
  const pathname = path.split(/[?#]/, 1)[0]!;
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (!lastSegment || lastSegment.startsWith(".")) return false;
  return !lastSegment.includes(".");
}

function withHtmlExtension(path: string): string {
  if (path === "/" || !isPagePath(path)) return path;
  const queryStart = path.search(/[?#]/);
  if (queryStart === -1) return `${path}.html`;
  return `${path.slice(0, queryStart)}.html${path.slice(queryStart)}`;
}
