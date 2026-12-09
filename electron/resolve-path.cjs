"use strict";

const fs = require("node:fs");
const path = require("node:path");

/**
 * 把协议请求的 pathname 解析为静态导出目录中的文件。
 * 依次尝试原路径、.html、/index.html，最后回退 404.html。
 * fileExists 可注入，便于在纯 Node 环境单测。
 */
function resolveAssetPath(outDir, pathname, fileExists = fs.existsSync) {
  if (typeof pathname !== "string") return { kind: "not-found" };

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { kind: "not-found" };
  }

  if (decoded.includes("\0")) return { kind: "not-found" };
  const segments = decoded.split(/[\\/]/);
  if (segments.includes("..")) return { kind: "not-found" };

  const relative = segments.filter(Boolean).join("/");
  const candidates = [];
  const push = (value) => {
    if (value && !candidates.includes(value)) candidates.push(value);
  };
  push(relative);
  if (!relative.endsWith(".html")) push(`${relative}.html`);
  if (relative) push(`${relative}/index.html`);
  if (!relative) push("index.html");

  const root = path.resolve(outDir);
  for (const candidate of candidates) {
    const absolute = path.resolve(root, candidate);
    if (absolute !== root && !absolute.startsWith(root + path.sep)) continue;
    if (fileExists(absolute)) return { kind: "file", path: absolute };
  }

  const fallback = path.join(root, "404.html");
  if (fileExists(fallback)) return { kind: "file", path: fallback, status: 404 };
  return { kind: "not-found" };
}

module.exports = { resolveAssetPath };
