const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3101";
const OUT_DIR = path.join(__dirname, "artifacts");

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);

  const canvases = page.locator("canvas");
  const count = await canvases.count();
  const webgl = canvases.nth(count - 1);
  const box = await webgl.boundingBox();

  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // OrbitControls: drag up lowers the camera elevation.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 130, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
  }

  const shot = path.join(OUT_DIR, "musasabi-3d-lowangle.png");
  await webgl.screenshot({ path: shot });
  console.log(JSON.stringify({ count, box, errors, shot }));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
