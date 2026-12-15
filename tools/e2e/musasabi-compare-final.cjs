const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const OUT = path.join(ROOT, "tools/e2e/artifacts/musasabi-compare-final.png");
const files = {
  official: path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png"),
  overlay: path.join(ROOT, "tools/e2e/artifacts/musasabi-exact-overlay.png"),
  app: path.join(ROOT, "tools/e2e/artifacts/musasabi-stage-current.png"),
  profile: path.join(ROOT, "tools/e2e/artifacts/musasabi-profile.png"),
};

const dataUrl = (file) => "data:image/png;base64," + fs.readFileSync(file).toString("base64");

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1040, height: 800 }, deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0;background:#fff;font:14px sans-serif">
      <div style="padding:8px">1) Official top view (crop x=0..1014, y=280..460)</div>
      <img src="${dataUrl(files.official)}" style="display:block;width:1014px;clip-path:inset(280px 0 90px 0);margin-top:-280px">
      <div style="padding:8px">2) Source polygons over official image (yellow=official B2 launch wedge + landing parallelogram)</div>
      <img src="${dataUrl(files.overlay)}" style="display:block;width:1014px">
      <div style="padding:8px">3) Live App 2D render (full 360cm)</div>
      <img src="${dataUrl(files.app)}" style="display:block;width:1014px">
      <div style="padding:8px">4) Corrected height profile (no road across gap; dashed arc = airborne)</div>
      <img src="${dataUrl(files.profile)}" style="display:block;width:900px">
    </body>`,
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(JSON.stringify({ out: OUT }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
