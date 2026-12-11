const { chromium } = require("@playwright/test");

const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100/simulator";

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${BASE_URL}?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('button[aria-label="调校参数"]')?.getAttribute("data-slot") === "button", undefined, { timeout: 30000 });
  await page.waitForTimeout(1000);
  let before = await page.evaluate(() => document.querySelectorAll('input[type="range"]').length);
  if (before === 0) await page.locator('button[aria-label="调校参数"]').click({ force: true });
  before = await page.evaluate(() => document.querySelectorAll('input[type="range"]').length);
  if (before === 0) await page.locator('button[aria-label="调校参数"]').dispatchEvent("click");
  if (before === 0) {
    await page.waitForFunction(() => document.querySelectorAll('input[type="range"]').length > 0, undefined, { timeout: 30000 });
  }
  const slider = page.locator('input[aria-label="最高车速"]');
  const sliderCount = await slider.count();
  await slider.fill("3.2");
  await page.evaluate(() => { window.__sim3dE2E = undefined; });
  await page.click('button[aria-label="播放"]');
  await page.waitForFunction(() => window.__sim3dE2E && window.__sim3dE2E.t > 1, undefined, { timeout: 30000 });
  const result = await page.evaluate(() => ({
    laneBadge: document.querySelector("[data-lane-index]")?.textContent?.trim() ?? null,
    sliderValue: document.querySelector('input[aria-label="最高车速"]')?.value ?? null,
    laneIndex: window.__sim3dE2E?.laneIndex ?? null,
    speed: window.__sim3dE2E?.speed ?? null,
  }));
  await page.screenshot({ path: "tools/e2e/artifacts/simulator-controls-lane-speed.png", fullPage: false });
  const pass = sliderCount === 1 && result.sliderValue === "3.2" && result.laneIndex !== null && /第 \d 道/.test(result.laneBadge ?? "") && errors.length === 0;
  console.log(JSON.stringify({ pass, sliderCount, result, errors }, null, 2));
  await browser.close();
  if (!pass) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
