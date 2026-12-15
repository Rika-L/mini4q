// B2 rendered-shape gate: verify from the actual canvas that the painted ramps
// hug the official two-half polygons (launch short wedge + landing parallelogram).
const { chromium } = require("@playwright/test");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";
const s = readEdges();

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("h1", { timeout: 30000 });
    await page.waitForTimeout(2000);

    const result = await page.evaluate((spec) => {
      const edgeY = (edge, px) => {
        if (px <= edge[0][0]) return edge[0][1];
        for (let i = 1; i < edge.length; i++) {
          const a = edge[i - 1], b = edge[i];
          if (px <= b[0]) return a[1] + ((px - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
        }
        return edge[edge.length - 1][1];
      };
      const canvas = document.querySelectorAll("canvas")[0];
      const ctx = canvas.getContext("2d");
      const w = canvas.width, h = canvas.height;
      const d = ctx.getImageData(0, 0, w, h).data;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const ramp = new Set();
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r > 195 && r < 240 && g > 205 && g < 245 && b > 215 && b < 252 && Math.abs(r - g) < 22) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          }
          // Ramp fill is warm/neutral tan; road base is bluish gray (b >= r).
          if (r > 155 && g > 155 && r >= b - 2 && g >= b - 12) ramp.add(x + "," + y);
        }
      }
      const mapX = (px) => minX + (px / 1014) * (maxX - minX);
      const mapY = (py) => minY + ((py - 292) / (457 - 292)) * (maxY - minY);
      const near = (ax, ay) => {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (ramp.has(Math.round(ax) + dx + "," + (Math.round(ay) + dy))) return true;
        }
        return false;
      };
      const bands = [
        { name: "launch", from: spec.launchStart, to: spec.launchEnd, top: spec.launchTop, bottom: spec.launchBottom },
        { name: "land", from: spec.landStart, to: spec.landEnd, top: spec.landTop, bottom: spec.landBottom },
      ];
      let total = 0, covered = 0;
      const perBand = [];
      for (const band of bands) {
        let bt = 0, bc = 0;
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
      return { perBand, coverage: Number((covered / total).toFixed(4)), rampPixels: ramp.size, band: { minX, maxX, minY, maxY } };
    }, s);

    console.log(JSON.stringify(result));
    if (result.coverage < 0.98) throw new Error(`Rendered ramps cover only ${(result.coverage * 100).toFixed(1)}% of official B2 polygons`);
    console.log("[OK] rendered ramps hug official B2 two-half polygons");
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
