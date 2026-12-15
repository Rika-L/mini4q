const { chromium } = require("@playwright/test");
const path = require("node:path");

const OUT_DIR = path.join(__dirname, "artifacts");
const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);
  const canvases = page.locator("canvas");
  const count = await canvases.count();
  for (let index = 0; index < count; index++) {
    await canvases.nth(index).screenshot({ path: path.join(OUT_DIR, `musasabi-canvas-${index}-2x.png`) });
  }
  console.log(JSON.stringify({ count }));
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
