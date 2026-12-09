"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { protocol } = require("electron");
const { resolveAssetPath } = require("./resolve-path.cjs");

const SCHEME = "mini4qu";
const HOST = "local";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

function contentType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

function textResponse(body, status) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

/** 必须在 app.ready 之前调用，secure + standard 才能让 IndexedDB 与绝对路径资源正常工作 */
function registerSchemes() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
      },
    },
  ]);
}

function installProtocol(outDir) {
  protocol.handle(SCHEME, async (request) => {
    let pathname;
    try {
      const url = new URL(request.url);
      if (url.host !== HOST) return textResponse("Forbidden", 403);
      pathname = url.pathname;
    } catch {
      return textResponse("Bad request", 400);
    }

    const resolved = resolveAssetPath(outDir, pathname);
    if (resolved.kind === "not-found") return textResponse("Not found", 404);

    try {
      const body = await fs.promises.readFile(resolved.path);
      return new Response(new Uint8Array(body), {
        status: resolved.status ?? 200,
        headers: { "content-type": contentType(resolved.path) },
      });
    } catch (error) {
      return textResponse(String(error), 500);
    }
  });
}

module.exports = { SCHEME, HOST, registerSchemes, installProtocol };
