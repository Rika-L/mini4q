// 决定性像素门禁：直接从官方原始 PNG 读取每个规格顶点处的像素，
// 断言它落在深色坡道轮廓线上（nearestDark=0）。不依赖任何缩放/映射/中间 json。
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const ROOT = path.join(__dirname, "..", "..");
const img = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(img).toString("base64");
const reader = require("./musasabi-spec-reader.cjs");
const s = reader.readEdges();

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage();
  await page.setContent(`<img id="i" src="${dataUrl}">`);
  await page.waitForFunction(() => document.getElementById("i").complete);
  const result = await page.evaluate(({ s }) => {
    const img = document.getElementById("i");
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const dark = (x, y) => { const i = (y * c.width + x) * 4; return d[i] < 120 && d[i+1] < 120 && d[i+2] < 120; };
    const edges = { ...s };
    const report = [];
    for (const key of ["landTop", "landBottom"]) {
      for (const [x, y] of edges[key]) {
        let best = 99;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= c.width || yy >= c.height) continue;
          if (dark(xx, yy)) best = Math.min(best, Math.hypot(dx, dy));
        }
        report.push({ edge: key, vertex: [x, y], nearestDark: +best.toFixed(1) });
      }
    }
    return report;
  }, { s });
  const worst = Math.max(...result.map((r) => r.nearestDark));
  const off = result.filter((r) => r.nearestDark > 0);
  console.log(`顶点总数 ${result.length}，压在官方黑边上的 ${result.length - off.length}，最大偏离 ${worst}px`);
  if (off.length) {
    console.error("未贴合顶点:", JSON.stringify(off));
    process.exitCode = 1;
  } else {
    console.log("[OK] 全部顶点精确落在官方逐像素坡道轮廓上");
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
