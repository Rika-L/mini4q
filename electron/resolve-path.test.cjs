"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { resolveAssetPath } = require("./resolve-path.cjs");

const outDir = path.resolve(__dirname, "..", "out");
const knownFiles = new Set([
  "index.html",
  "editor.html",
  "404.html",
  "models/foo.html",
  "models/index.html",
  "_next/static/chunk.js",
]);
const fileExists = (absolute) => knownFiles.has(path.relative(outDir, absolute).replace(/\\/g, "/"));
const relativePath = (result) => path.relative(outDir, result.path).replace(/\\/g, "/");

test("根路径解析到 index.html", () => {
  assert.equal(resolveAssetPath(outDir, "/", fileExists).path, path.join(outDir, "index.html"));
});

test("无扩展名页面回退到 .html", () => {
  const result = resolveAssetPath(outDir, "/editor", fileExists);
  assert.equal(relativePath(result), "editor.html");
});

test("动态详情页解析到预渲染文件", () => {
  const result = resolveAssetPath(outDir, "/models/foo", fileExists);
  assert.equal(relativePath(result), "models/foo.html");
});

test("静态资源按原路径命中，不追加 .html", () => {
  const result = resolveAssetPath(outDir, "/_next/static/chunk.js", fileExists);
  assert.equal(relativePath(result), "_next/static/chunk.js");
});

test("未知路径回退 404.html 并标记 404", () => {
  const result = resolveAssetPath(outDir, "/missing", fileExists);
  assert.equal(relativePath(result), "404.html");
  assert.equal(result.status, 404);
});

test("目录穿越与编码穿越被拒绝", () => {
  assert.equal(resolveAssetPath(outDir, "/../../package.json", fileExists).kind, "not-found");
  assert.equal(resolveAssetPath(outDir, "/%2e%2e/package.json", fileExists).kind, "not-found");
});
