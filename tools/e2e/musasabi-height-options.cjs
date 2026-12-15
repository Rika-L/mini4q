const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const ART = path.join(ROOT, "tools/e2e/artifacts");
const OUT = path.join(ROOT, "docs/research/images/musasabi/musasabi-height-options.png");

const dataUrl = (file) => "data:image/png;base64," + fs.readFileSync(file).toString("base64");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });

  const official = dataUrl(path.join(ROOT, "docs/research/images/musasabi/tamiya-section-musasabi.png"));
  const p100 = dataUrl(path.join(ART, "musasabi-3d-peak100.png"));
  const p180 = dataUrl(path.join(ART, "musasabi-3d-peak180.png"));
  const p250 = dataUrl(path.join(ART, "musasabi-3d-peak250.png"));

  await page.setContent(`<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
    <div style="padding:16px 22px;font-size:19px;font-weight:700">飞鼠换道器 · 坡顶高度三档对照（当前 100mm，供选择）</div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;padding:0 22px 22px">
      ${[
        ["官方立体剖面图（田宫，明显高台）", official, "#fff"],
        ["当前 100mm（已很贴地，起伏不明显）", p100, "#0f1b2b"],
        ["180mm（起伏明显但克制）", p180, "#0f1b2b"],
        ["250mm（最接近官方立体图高台感）", p250, "#0f1b2b"],
      ].map(([label, src, bg]) => `
        <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
          <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">${label}</div>
          <div style="height:330px;display:flex;align-items:center;justify-content:center;background:${bg}">
            <img src="${src}" style="max-width:100%;max-height:100%;object-fit:contain">
          </div>
        </section>`).join("")}
    </div>
  </body></html>`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(JSON.stringify({ out: OUT }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
