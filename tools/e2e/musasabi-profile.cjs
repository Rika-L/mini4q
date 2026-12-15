const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";
const OUT = path.join(__dirname, "artifacts/musasabi-profile.png");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector("svg[aria-label*='高度剖面']", { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.locator("svg[aria-label*='高度剖面']").screenshot({ path: OUT });
  console.log(JSON.stringify({ out: OUT, bytes: fs.statSync(OUT).size }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
