// 真实运行时 flip 证据：从核心 samplePiece 读正接 / 翻转后的 7 条 LaneSurface，
// 把两条坡道投影成俯视对照图，并逐点断言翻转版 centerline.y = -正接版 centerline.y。
// 这直接覆盖用户诉求「左右两边应该是镜像的」「把右边的镜像过去」。
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "docs/research/images/musasabi/musasabi-flip-runtime.png");

(async () => {
  // 借助 Vite 的测试运行时把 TS 源码结果导出为 JSON，避免复制几何算法。
  const probe = path.join(ROOT, "tools/e2e/.musasabi-flip-probe.test.ts");
  const jsonOut = path.join(ROOT, "tools/e2e/artifacts/musasabi-flip-probe.json");
  fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
  fs.writeFileSync(probe, `
import { it, expect } from "vitest";
import fs from "node:fs";
import { samplePiece } from "../../src/core/geom/sample";
import { getPieceDef } from "../../src/core/catalog";
it("dump flip surfaces", () => {
  const def = getPieceDef("musasabi-changer")!;
  const entry = { x: 0, y: 0, heading: 0, z: 0, roll: 0 };
  const normal = samplePiece(def, entry, false, 59).surfaces!;
  const flipped = samplePiece(def, entry, true, 59).surfaces!;
  const ramp = (surfaces: typeof normal) => surfaces.slice(5).map((surface) => ({
    lane: surface.lane,
    centerline: surface.centerline.map((point) => ({ x: point.x, y: point.y, z: point.z })),
    left: surface.left.map((point) => ({ x: point.x, y: point.y })),
    right: surface.right.map((point) => ({ x: point.x, y: point.y })),
  }));
  const result = { normal: ramp(normal), flipped: ramp(flipped) };
  fs.writeFileSync("${jsonOut.replace(/\\/g, "/")}", JSON.stringify(result));
  for (let rampIndex = 0; rampIndex < 2; rampIndex++) {
    const n = result.normal[rampIndex]!.centerline;
    const f = result.flipped[rampIndex]!.centerline;
    expect(f.length).toBe(n.length);
    for (let i = 0; i < n.length; i++) expect(f[i]!.y).toBeCloseTo(-n[i]!.y, 8);
  }
});
`);
  try {
    const { spawnSync } = require("node:child_process");
    const vitestBin = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");
    const result = spawnSync(process.execPath, [vitestBin, "run", "tools/e2e/.musasabi-flip-probe.test.ts"], {
      cwd: ROOT, stdio: "inherit",
    });
    if (result.status !== 0) throw new Error("flip 采样探针失败");
  } finally {
    fs.rmSync(probe, { force: true });
  }

  const data = JSON.parse(fs.readFileSync(jsonOut, "utf8"));
  const allPoints = [...data.normal, ...data.flipped].flatMap((ramp) => ramp.left.concat(ramp.right));
  const minX = Math.min(...allPoints.map((p) => p.x));
  const maxX = Math.max(...allPoints.map((p) => p.x));
  const W = 560, H = 160, pad = 12;
  const sx = (W - pad * 2) / (maxX - minX);
  const sy = sx;
  const project = (p) => {
    const x = pad + (p.x - minX) * sx;
    const y = H / 2 - p.y * sy;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const polygons = (ramps) => ramps.map((ramp) => {
    const pts = [...ramp.left, ...ramp.right.slice().reverse()];
    return `<polygon points="${pts.map((p) => project(p)).join(" ")}" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/>`;
  }).join("");
  const svg = (ramps, label) => `
    <div style="text-align:center">
      <div style="font:600 15px sans-serif;padding:6px">${label}</div>
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="background:#eef2f6;border:1px solid #94a3b8">
        <line x1="0" y1="${H/2}" x2="${W}" y2="${H/2}" stroke="#64748b" stroke-width="1" stroke-dasharray="4 3"/>
        ${[-1, 0, 1].map((i) => `<line x1="0" y1="${H/2 + i*28}" x2="${W}" y2="${H/2 + i*28}" stroke="#cbd5e1" stroke-width="1"/>`).join("")}
        ${polygons(ramps)}
      </svg>
    </div>`;

  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: W * 2 + 60, height: H + 70 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><html><body style="margin:0;font-family:sans-serif;background:#fff;display:flex;gap:20px;padding:10px">
    ${svg(data.normal, "正接 samplePiece(flip=false)：坡道在下半部")}
    ${svg(data.flipped, "翻转 samplePiece(flip=true)：逐点镜像到上半部")}
  </body></html>`);
  await page.screenshot({ path: OUT, fullPage: true });
  console.log(JSON.stringify({ out: OUT, ramps: data.normal.length, pointsPerRamp: data.normal.map((ramp) => ramp.centerline.length), mirrored: true }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
