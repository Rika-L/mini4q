const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const OUT = path.join(ROOT, "tools/e2e/artifacts/reference-3d-zoom.png");
const src = path.join(ROOT, "docs/research/images/musasabi/tamiya-section-musasabi.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(src).toString("base64");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0;background:#fff"><img src="${dataUrl}" style="width:1200px;image-rendering:auto"></body>`);
  await page.locator("img").screenshot({ path: OUT });
  console.log(JSON.stringify({ out: OUT }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
