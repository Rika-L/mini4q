// Reverse coverage check: rasterize the official ramp polygons and verify the
// app actually paints every part of them — the existing render-vs-official
// test only proves the rendered pixels are a SUBSET, which misses an
// under-drawn ramp.
const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = "E:/mini4qu";
const OUT = path.join(ROOT, "tools/e2e/artifacts/musasabi-coverage.png");
const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";

const spec = readEdges();
const { launchTop, launchBottom, landTop, landBottom, launchStart, launchEnd, landStart, landEnd } = spec;
const edgeY = (edge, px) => {
  if (px <= edge[0][0]) return edge[0][1];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1], b = edge[i];
    if (px <= b[0]) return a[1] + (px - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
  }
  return edge[edge.length - 1][1];
};

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2000);

  const data = await page.evaluate(() => {
    const canvas = document.querySelectorAll("canvas")[0];
    const ctx = canvas.getContext("2d");
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const ramp = new Set();
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 195 && r < 240 && g > 205 && g < 245 && b > 215 && b < 252 && Math.abs(r - g) < 22) {
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
        // Any warm ramp color: yellow/orange peak OR the cream low end.
        // The low end is cream (~246,231,170..197); the gray road is ~230,235,240 (b>r).
        if (r > 155 && g > 155 && r >= b - 2 && g >= b - 12) ramp.add(x + "," + y);
      }
    }
    return { minX, maxX, minY, maxY, ramp: [...ramp], width: canvas.width, height: canvas.height };
  });

  const bw = data.maxX - data.minX;
  const bh = data.maxY - data.minY;
  const rampSet = new Set(data.ramp);
  const mapX = (px) => data.minX + (px / 1014) * bw;
  const mapY = (py) => data.minY + ((py - 292) / (457 - 292)) * bh;
  const near = (ax, ay) => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (rampSet.has(Math.round(ax) + dx + "," + (Math.round(ay) + dy))) return true;
    }
    return false;
  };

  const bands = [
    { name: "launch", from: launchStart, to: launchEnd, top: launchTop, bottom: launchBottom },
    { name: "land", from: landStart, to: landEnd, top: landTop, bottom: landBottom },
  ];
  let total = 0, covered = 0;
  const perBand = [];
  for (const band of bands) {
    let bt = 0, bc = 0;
    // Step inside the polygon by 1px to avoid anti-aliasing at the exact
    // cut edge (px=550 maps to the gap boundary, which has no solid fill).
    for (let px = band.from + 1; px < band.to; px += 2) {
      const top = edgeY(band.top, px), bottom = edgeY(band.bottom, px);
      for (let py = top + 2; py < bottom - 2; py += 2) {
        bt++;
        if (near(mapX(px), mapY(py))) bc++;
      }
    }
    total += bt; covered += bc;
    perBand.push({ name: band.name, total: bt, covered: bc, ratio: Number((bc / bt).toFixed(4)) });
  }
  const ratio = covered / total;
  console.log(JSON.stringify({ band: { minX: data.minX, maxX: data.maxX, minY: data.minY, maxY: data.maxY }, rampPixels: rampSet.size, perBand, coverage: Number(ratio.toFixed(4)) }));

  if (ratio < 0.98) {
    console.error(`Official ramp polygons only ${(ratio * 100).toFixed(1)}% covered by rendered ramp pixels`);
    process.exitCode = 1;
  }
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
