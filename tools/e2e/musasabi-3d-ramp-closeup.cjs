const { chromium } = require("@playwright/test");
const path = require("node:path");

const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";
const OUT = path.join(__dirname, "artifacts", "musasabi-3d-ramp-closeup.png");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);

  const canvases = page.locator("canvas");
  const webgl = canvases.nth((await canvases.count()) - 1);
  const box = await webgl.boundingBox();
  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy - 70, { steps: 20 });
    await page.mouse.up();
    await page.mouse.wheel(0, -560);
    await page.waitForTimeout(1200);
  }
  await webgl.screenshot({ path: OUT });
  await browser.close();
  console.log(JSON.stringify({ out: OUT }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
