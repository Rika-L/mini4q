const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const src = path.join(ROOT, "docs/research/images/musasabi/tamiya-section-musasabi.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(src).toString("base64");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 3 });
  await page.setContent(`<body style="margin:0;background:#fff">
    <div style="width:1200px;height:657px;overflow:hidden;position:relative">
      <img src="${dataUrl}" style="position:absolute;left:-100px;top:-60px;width:1000px;image-rendering:auto">
    </div>
  </body>`);
  await page.screenshot({ path: path.join(ROOT, "tools/e2e/artifacts/reference-launch-ramp.png") });
  await browser.close();
  console.log(JSON.stringify({ out: "reference-launch-ramp.png" }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
