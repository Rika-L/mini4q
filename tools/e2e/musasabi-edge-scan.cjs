// Full edge scan: verify not only vertices but every interpolated edge point
// lands on the official ramp's dark-line runs. Catches curved edges that
// vertex-only checks would miss.
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = path.join(__dirname, "..", "..");
const img = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(img).toString("base64");
const s = readEdges();
const edgeY = (edge, px) => {
  if (px <= edge[0][0]) return edge[0][1];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1], b = edge[i];
    if (px <= b[0]) return a[1] + ((px - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return edge[edge.length - 1][1];
};

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage();
    await page.setContent(`<img id="i" src="${dataUrl}">`);
    await page.waitForFunction(() => document.getElementById("i").complete);
    const runs = await page.evaluate(() => {
      const im = document.getElementById("i");
      const c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const dark = (px, py) => { const k = (py * c.width + px) * 4; return d[k] < 120 && d[k + 1] < 120 && d[k + 2] < 120; };
      const out = {};
      for (let px = 140; px <= 880; px++) {
        const rr = []; let st = -1;
        for (let y = 280; y <= 470; y++) {
          if (dark(px, y)) { if (st < 0) st = y; }
          else if (st >= 0) { rr.push([st, y - 1]); st = -1; }
        }
        if (st >= 0) rr.push([st, 470]);
        out[px] = rr;
      }
      return out;
    });

    let failed = false;
    const check = (name, edge, x0, x1) => {
      let sum = 0, count = 0, max = 0, worst = null;
      for (let px = x0; px <= x1; px += 2) {
        const actual = edgeY(edge, px);
        const rr = runs[px] || [];
        const dist = rr.reduce((best, [a, b]) => {
          const d = actual >= a && actual <= b ? 0 : Math.min(Math.abs(actual - a), Math.abs(actual - b));
          return Math.min(best, d);
        }, 99);
        sum += dist; count++;
        if (dist > max) { max = dist; worst = { px, actual: +actual.toFixed(1), runs: rr }; }
      }
      const avg = sum / count;
      console.log(`${name}: 平均 ${avg.toFixed(3)}px 最大 ${max.toFixed(2)}px worst=${JSON.stringify(worst)}`);
      if (avg > 1 || max > 3) failed = true;
    };
    check("起跳上缘", s.launchTop, s.launchStart, 400);
    check("起跳下缘", s.launchBottom, s.launchStart, 400);
    check("落地分配上缘", s.landTop, s.landStart, 725);
    check("落地分配下缘", s.landBottom, s.landStart, 725);
    if (failed) throw new Error("整条边线偏离官方轮廓过大");
    console.log("[OK] 整条边线逐列贴合官方轮廓");
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
