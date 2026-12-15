// End-to-end: extract the app's rendered ramp pixels, map them back into the
// official top-view coordinate system, and overlay on the official crop.
const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = "E:/mini4qu";
const OUT = path.join(ROOT, "tools/e2e/artifacts/musasabi-render-vs-official.png");
const OFFICIAL = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";
const officialUrl = "data:image/png;base64," + fs.readFileSync(OFFICIAL).toString("base64");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2000);

  // Read the actual 2D canvas: gray track-band bounds + yellow ramp pixels.
  const extracted = await page.evaluate(() => {
    const canvas = document.querySelectorAll("canvas")[0];
    const ctx = canvas.getContext("2d");
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const yellow = [];
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        // gray track band
        if (r > 195 && r < 240 && g > 205 && g < 245 && b > 215 && b < 252 && Math.abs(r - g) < 22) {
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
        // yellow ramp fill (high R+G, low B)
        if (r > 220 && g > 180 && g < 235 && b < 170 && r - b > 70) yellow.push([x, y]);
      }
    }
    return { minX, maxX, minY, maxY, yellow };
  });

  console.log(JSON.stringify({
    band: { minX: extracted.minX, maxX: extracted.maxX, minY: extracted.minY, maxY: extracted.maxY },
    yellowPixels: extracted.yellow.length,
  }));

  // Quantitative check: map every yellow pixel to official coords and verify it
  // lands inside one of the two official ramp polygons (with a small tolerance).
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
  const bw = extracted.maxX - extracted.minX;
  const bh = extracted.maxY - extracted.minY;
  let inside = 0;
  for (const [ax, ay] of extracted.yellow) {
    const px = ((ax - extracted.minX) / bw) * 1014;
    const py = 292 + ((ay - extracted.minY) / bh) * (457 - 292);
    const inLaunch = px >= launchStart && px <= launchEnd && py >= edgeY(launchTop, px) - 6 && py <= edgeY(launchBottom, px) + 6;
    const inLand = px >= landStart && px <= landEnd && py >= edgeY(landTop, px) - 6 && py <= edgeY(landBottom, px) + 6;
    if (inLaunch || inLand) inside++;
  }
  const insideRatio = inside / extracted.yellow.length;
  console.log(JSON.stringify({ insideRatio: Number(insideRatio.toFixed(4)), inside, total: extracted.yellow.length }));
  if (insideRatio < 0.95) {
    console.error(`Rendered ramps drift from official polygons: only ${(insideRatio * 100).toFixed(1)}% inside`);
    process.exitCode = 1;
  }

  await page.setContent(`<body style="margin:0;background:#fff;font:14px sans-serif">
    <div style="padding:6px">App 实际渲染的坡道像素（红点）映射回官方俯视图坐标；黑线=官方坡道边缘</div>
    <canvas id="c" width="1014" height="180"></canvas>
  </body>`);
  await page.evaluate(({ officialUrl, extracted }) => {
    const canvas = document.getElementById("c");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.src = officialUrl;
    const cropY = 280;
    // Map app canvas coords -> official coords using the gray track band.
    const bw = extracted.maxX - extracted.minX;
    const bh = extracted.maxY - extracted.minY;
    const mapX = (x) => ((x - extracted.minX) / bw) * 1014;
    const mapY = (y) => 292 + ((y - extracted.minY) / bh) * (457 - 292) - cropY;
    img.onload = () => {
      ctx.drawImage(img, 0, cropY, 1014, 180, 0, 0, 1014, 180);
      ctx.fillStyle = "rgba(255,40,40,0.55)";
      for (const [x, y] of extracted.yellow) {
        ctx.fillRect(mapX(x), mapY(y), 1.2, 1.2);
      }
      window.__rendered = true;
    };
  }, { officialUrl, extracted });
  await page.waitForFunction(() => window.__rendered === true, { timeout: 15000 });
  await page.locator("canvas").screenshot({ path: OUT });
  console.log(JSON.stringify({ out: OUT }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
