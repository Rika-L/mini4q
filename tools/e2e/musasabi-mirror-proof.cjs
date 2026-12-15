// 生成“官方俯视 / App 2D”镜像版对照截图。
const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "docs/research/images/musasabi/musasabi-official-proof.png");
const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";
const official = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(official).toString("base64");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, {
    waitUntil: "domcontentloaded", timeout: 60000,
  });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);

  const canvases = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll("canvas"));
    return all.map((canvas) => ({
      url: canvas.toDataURL("image/png"),
      width: canvas.width,
      height: canvas.height,
    }));
  });
  const main = canvases.find((canvas) => canvas.width > canvas.height * 2 && canvas.width > 400) || canvases[0];
  if (!main) throw new Error("找不到 2D 赛道 canvas");

  const officialCell = `<div style="margin-bottom:12px"><div style="font:600 15px sans-serif;padding:5px 0">田宫 2020 官方俯视图（落地段逐像素扫描源）</div>
    <img src="${dataUrl}" style="display:block;width:1014px;border:1px solid #94a3b8;clip-path:inset(280px 0 90px 0);margin-top:-280px"></div>`;
  const appCell = `<div style="margin-bottom:12px"><div style="font:600 15px sans-serif;padding:5px 0">App 2D 渲染：右半落地段为官方形状源，左半起跳段中心对称镜像，坡唇正对、中间错位断口</div>
    <img src="${main.url}" style="display:block;width:1014px;border:1px solid #94a3b8"></div>`;

  await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff;font-family:sans-serif;padding:14px">
    <h2>飞鼠换道器 — 镜像版还原（落地段贴官方俯视 / 起跳段严格镜像，360 cm / 100 mm）</h2>
    ${officialCell}${appCell}
  </body></html>`);
  await page.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(JSON.stringify({ out: OUT, canvas: { width: main.width, height: main.height } }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
