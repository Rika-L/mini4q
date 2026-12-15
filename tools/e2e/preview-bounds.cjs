const { chromium } = require("@playwright/test");
const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  for (const id of ["musasabi-changer", "start-120", "straight-120"]) {
    await page.goto(`${BASE_URL}/models/${id}?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(1800);
    const data = await page.evaluate(() => {
      const canvas = document.querySelectorAll("canvas")[0];
      if (!canvas) return null;
      const ctx = canvas.getContext("2d");
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let minX = 9999, maxX = -1, minY = 9999, maxY = -1;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4;
          const r = image.data[i], g = image.data[i + 1], b = image.data[i + 2];
          if (r > 185 && r < 245 && g > 195 && g < 250 && b > 205 && b < 255 && Math.abs(r - g) < 28) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          }
        }
      }
      return { w: canvas.width, h: canvas.height, minX, maxX, minY, maxY };
    });
    console.log(id, JSON.stringify(data));
  }
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
