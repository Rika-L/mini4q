const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";
const OUT_DIR = path.join(__dirname, "artifacts");

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    const text = message.text();
    // 浏览器自动请求 /favicon.ico 的 404 与零件实现无关
    if (message.type() === "error" && !text.includes("Failed to load resource")) errors.push(`console: ${text}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`http ${response.status()}: ${response.url()}`);
  });

  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);

  const heading = await page.locator("h1").first().textContent();
  const canvases = await page.locator("canvas").count();
  const facts = await page.evaluate(() =>
    [...document.querySelectorAll("dl div")].slice(0, 12).map((node) => node.textContent?.trim()),
  );
  // 2D 预览必须完整显示 360cm 零件：右边界不能被画布裁切（曾有单位换算 bug 导致右半段丢失）。
  const trackBounds = await page.evaluate(() => {
    const canvas = document.querySelectorAll("canvas")[0];
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = Infinity, maxX = -Infinity;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        const r = image.data[i], g = image.data[i + 1], b = image.data[i + 2];
        if (r > 185 && r < 245 && g > 195 && g < 250 && b > 205 && b < 255 && Math.abs(r - g) < 28) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
    }
    return { canvasWidth: canvas.width, minX, maxX };
  });
  const shot = path.join(OUT_DIR, "musasabi-detail.png");
  await page.screenshot({ path: shot, fullPage: true });

  // 编辑器零件库应能找到飞鼠换道器（从模型详情“在编辑器中使用”跳转）
  await page.goto(`${BASE_URL}/?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByRole("link", { name: /打开编辑器/ }).first().click({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const library = await page.evaluate(() => document.body.innerText.includes("飞鼠换道器"));

  const clipped = !trackBounds || trackBounds.maxX >= trackBounds.canvasWidth - 1 || trackBounds.minX <= 0;
  console.log(JSON.stringify({ heading, canvases, facts, library, trackBounds, clipped, errors, shot }, null, 2));
  await browser.close();
  if (!heading || !String(heading).includes("飞鼠")) process.exitCode = 1;
  if (!library) process.exitCode = 1;
  if (clipped) process.exitCode = 1;
  if (errors.length) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
