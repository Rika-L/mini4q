const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const IMG = path.join(ROOT, "docs/research/images/musasabi");
const OUT_ART = path.join(ROOT, "tools/e2e/artifacts/musasabi-launch-alignment.png");
const OUT_DOC = path.join(IMG, "musasabi-launch-alignment.png");

const img = "data:image/png;base64," + fs.readFileSync(path.join(IMG, "official-musasabi-top.png")).toString("base64");

const deg = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
const launchCenter = [(425 + 425) / 2, (391 + 413) / 2];
const landingCenter = [(550 + 550) / 2, (323 + 367) / 2];
// 这些点来自 buildVisualScene 的真实采样（见 changelog「飞行方向严密验证」：
// 上缘爬升段飞出，末端 x=425 是折返端面不作行驶方向），下组数值经口径修正后锁定。
const launchStart = [63.905325443786985, 20.810909090909092];
const launchLip = [112.5, 6.519500000000015];
const land0 = [234.31952662721892, -22.098181818181818];
const land1 = [238.5, -22.799924242424247];
const landingMouth = [land0[0], -12.658181818181818];
const flightHeading = deg(launchLip, landingMouth);
const launchHeadingActual = deg(launchStart, launchLip);
const landingHeadingActual = deg(land0, land1);
const laneOffsetCm = ((landingCenter[1] - launchCenter[1]) / 165) * 59;
const gapCm = ((landingCenter[0] - launchCenter[0]) / 1014) * 360;
const jumpAngle = Math.atan2(Math.abs(laneOffsetCm), gapCm) * 180 / Math.PI;

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><body style="margin:0;background:#fff;font:14px sans-serif;color:#111">
      <div style="padding:12px 18px;font-size:18px;font-weight:700">飞鼠换道器坡顶正对性测量（官方 2020 俯视坐标）</div>
      <div style="padding:0 18px 12px;color:#444">数值来自 buildVisualScene 的真实采样点（口径见 changelog）；负角度表示朝赛道上方换道。</div>
      <div style="margin:0 18px;width:1400px;height:550px;overflow:hidden;border:1px solid #ccd">
        <img src="${img}" style="position:absolute;left:0;top:0;width:1400px;height:550px">
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 18px">
        <div style="padding:12px;border:1px solid #ddd;border-radius:8px"><b>起跳行驶方向</b><br><span style="font-size:22px">${launchHeadingActual.toFixed(1)}°</span></div>
        <div style="padding:12px;border:1px solid #ddd;border-radius:8px"><b>上缘飞越方向</b><br><span style="font-size:22px">${flightHeading.toFixed(1)}°</span></div>
        <div style="padding:12px;border:1px solid #ddd;border-radius:8px"><b>落地行驶方向</b><br><span style="font-size:22px">${landingHeadingActual.toFixed(1)}°</span></div>
        <div style="padding:12px;border:1px solid #ddd;border-radius:8px"><b>端面错位换道角</b><br><span style="font-size:22px">${jumpAngle.toFixed(1)}°</span></div>
      </div>
      <div style="margin:0 18px;color:#444">结论：场景真实采样显示起跳上缘 ${launchHeadingActual.toFixed(1)}°、上缘飞越 ${flightHeading.toFixed(1)}°、落地入口 ${landingHeadingActual.toFixed(1)}° 同向且最大偏差 ${Math.max(Math.abs(launchHeadingActual - flightHeading), Math.abs(flightHeading - landingHeadingActual)).toFixed(1)}° &lt;10°；端面横向错位 ${Math.abs(laneOffsetCm).toFixed(1)}cm 产生约 ${jumpAngle.toFixed(1)}° 的换道角，与 Lane5 25° 同量级。</div>
    </body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: OUT_ART, fullPage: true });
    fs.copyFileSync(OUT_ART, OUT_DOC);
    console.log(JSON.stringify({ launchHeadingActual, flightHeading, landingHeadingActual, jumpAngle, out: OUT_DOC }));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
