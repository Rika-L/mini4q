const { chromium } = require("@playwright/test");
const path = require("node:path");
const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";
const OUT = path.join(__dirname, "artifacts/musasabi-gallery.png");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${BASE_URL}/models?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("h1", { timeout: 30000 });
  const card = page.locator('a[href*="musasabi-changer"], [role="img"][aria-label*="musasabi"]').first();
  if (!(await card.count())) throw new Error("找不到飞鼠换道器图鉴卡片");

  const thumbnail = card.locator('[role="img"]').last();
  await thumbnail.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[aria-label="musasabi-changer 立体缩略图"] canvas');
    const context = canvas && canvas.getContext("2d");
    if (!context || !canvas.width || !canvas.height) return false;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const background = [pixels[0], pixels[1], pixels[2]];
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] !== background[0] || pixels[index + 1] !== background[1] || pixels[index + 2] !== background[2]) return true;
    }
    return false;
  }, null, { timeout: 30000 });

  await card.screenshot({ path: OUT });
  await page.screenshot({ path: path.join(__dirname, "artifacts/musasabi-gallery-full.png"), fullPage: true });
  console.log(JSON.stringify({ out: OUT, errors }));
  await browser.close();
  if (errors.length) process.exitCode = 1;
})().catch((error) => { console.error(error); process.exitCode = 1; });
