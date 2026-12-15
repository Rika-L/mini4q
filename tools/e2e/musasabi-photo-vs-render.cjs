const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const IMG = path.join(ROOT, "docs/research/images/musasabi");
const ART = path.join(ROOT, "tools/e2e/artifacts");
const OUT_DOC = path.join(IMG, "musasabi-photo-vs-render.png");
const OUT_ART = path.join(ART, "musasabi-photo-vs-render.png");

const dataUrl = (file) => "data:image/png;base64," + fs.readFileSync(file).toString("base64");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1350 }, deviceScaleFactor: 1 });

  const officialSection = dataUrl(path.join(IMG, "tamiya-section-musasabi.png"));
  const officialTop = dataUrl(path.join(IMG, "official-musasabi-top.png"));
  const our3d = dataUrl(path.join(ART, "musasabi-3d-lowangle.png"));
  const our2d = dataUrl(path.join(ART, "musasabi-canvas-0-2x.png"));

  await page.setContent(`<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
    <div style="padding:18px 24px;font-size:20px;font-weight:700">飞鼠换道器 · 实物图 vs 平台还原（并排对照）</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 24px 24px">
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:10px 14px;font-size:15px;font-weight:600;border-bottom:1px solid #eef">① 官方立体剖面图（田宫）</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#fff">
          <img src="${officialSection}" style="max-width:100%;max-height:100%;object-fit:contain">
        </div>
        <div style="padding:8px 14px;font-size:12px;color:#555">双端起伏跳台 + 中间断口，车腾空飞越换道；可见支架（按需求已在本平台省略）</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:10px 14px;font-size:15px;font-weight:600;border-bottom:1px solid #eef">② 平台 3D 低角度侧视（本次还原）</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#0f1b2b">
          <img src="${our3d}" style="max-width:100%;max-height:100%;object-fit:contain">
        </div>
        <div style="padding:8px 14px;font-size:12px;color:#555">同样的双端起伏 + 断口两端垂直切面；长度 360cm、无门形支撑</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:10px 14px;font-size:15px;font-weight:600;border-bottom:1px solid #eef">③ 官方俯视图（田宫 2020）</div>
        <div style="height:300px;display:flex;align-items:center;justify-content:center;background:#fff;overflow:hidden">
          <img src="${officialTop}" style="width:100%;transform:translateY(-45%)">
        </div>
        <div style="padding:8px 14px;font-size:12px;color:#555">楔形起跳段 + 平行四边形落地段，同向、错位断口</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:10px 14px;font-size:15px;font-weight:600;border-bottom:1px solid #eef">④ 平台 2D 俯视（本次还原）</div>
        <div style="height:300px;display:flex;align-items:center;justify-content:center;background:#fff">
          <img src="${our2d}" style="max-width:100%;max-height:100%;object-fit:contain">
        </div>
        <div style="padding:8px 14px;font-size:12px;color:#555">逐像素对齐官方多边形；坡道像素 100% 落在官方轮廓内</div>
      </section>
    </div>
  </body></html>`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT_ART, fullPage: true });
  fs.copyFileSync(OUT_ART, OUT_DOC);
  await browser.close();
  console.log(JSON.stringify({ out: OUT_DOC }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
