const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");
const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100";
const OUT = path.join(__dirname, "artifacts/musasabi-editor-added.png");

(async () => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack || String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.goto(`${BASE_URL}/editor?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByLabel("搜索零件").waitFor({ timeout: 30000 });
  await page.waitForTimeout(2000);

  const search = page.getByLabel("搜索零件");
  const searchCount = await search.count();
  await search.fill("飞鼠");
  await page.waitForTimeout(600);
  const addButton = page.getByRole("button", { name: /添加飞鼠换道器/ });
  const addCount = await addButton.count();
  if (addCount) {
    await addButton.first().click();
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path: OUT, fullPage: true });
  const body = await page.evaluate(() => document.body.innerText);
  console.log(JSON.stringify({
    searchCount,
    addCount,
    addedVisible: body.includes("飞鼠换道器"),
    errors,
    out: OUT,
  }));
  const fatal = errors.filter((error) => error.startsWith("TypeError") || error.startsWith("ReferenceError") || error.startsWith("RangeError"));
  if (!addCount || fatal.length) process.exitCode = 1;
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
