/**
 * GitHub Pages 项目站点会把应用挂在 /mini4q 子路径下。
 * next/link 会自动应用 basePath，但站内普通 <a> 和原生 <img src> 不会，
 * 因此统一用这个 helper 给根相对路径补前缀。
 */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

/** 给站内根相对路径补上部署子路径；外部链接和已经是子路径的地址原样返回。 */
export function withBasePath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}
