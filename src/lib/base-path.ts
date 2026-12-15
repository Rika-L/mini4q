/**
 * GitHub Pages 项目站点会把应用挂在 /mini4q 子路径下。
 * next/link 会自动应用 basePath，但站内普通 <a> 和原生 <img src> 不会，
 * 因此统一用这个 helper 给根相对路径补前缀。
 */
// 部署配置可能带多个尾斜杠或只填 "/"，逐一剥到规范的 "/xxx" 或空串，
// 否则会生成以 "//" 开头的协议相对链接，在静态站点里指向外部主机。
const RAW_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const BASE_PATH = RAW_BASE_PATH.replace(/\/+$/, "");

/**
 * 给站内根相对路径补上部署子路径；外部链接和已经是子路径的地址原样返回。
 *
 * Pages 构建是静态导出，产物是 `/editor.html` 这样的文件；GitHub Pages 不会
 * 自动把无扩展名路径解析到对应 HTML，因此站内链接必须带 `.html`。
 * 本地开发和桌面端静态导出仍用无扩展名路径：开发服务器能正常路由，桌面端
 * WebView 的协议处理器也会自动回退到 `.html`。
 */
export function withBasePath(path: string): string {
  // 导入的赛道元信息与持久化链接可能是 null 或非字符串；统一按空路径处理，
  // 避免渲染 <a>/<img> 时因 .startsWith 抛错中断整页。
  if (typeof path !== "string") return "";
  // 以 // 开头的是协议相对 URL（如 //cdn.example.com/x.png），指向外部主机；
  // 它虽然以 / 开头但不是站内根相对路径，不能被加上 basePath。
  if (!path.startsWith("/") || path.startsWith("//")) return path;

  const pathnameEnd = path.search(/[?#]/);
  const pathname = pathnameEnd === -1 ? path : path.slice(0, pathnameEnd);
  const suffix = pathnameEnd === -1 ? "" : path.slice(pathnameEnd);
  if (!BASE_PATH) return path;
  // 从 pathname 而非含查询串的原串上剥离 base："/mini4q?x=1" 也要按裸 base 归一到 "/mini4q/?x=1"，
  // 否则同一入口带不带查询串会得到两种路径，后者在静态导出下指不到站点根。
  const relative = (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))
    ? pathname.slice(BASE_PATH.length) || "/"
    : pathname;
  return `${BASE_PATH}${withHtmlExtension(relative + suffix)}`;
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
