// A/B comparison: current strict-mirror launch vs the official top-view
// wedge-shaped launch. Lets the user pick visually instead of guessing.
const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = "E:/mini4qu";
const IMG = path.join(ROOT, "docs/research/images/musasabi");
const OUT = path.join(IMG, "musasabi-ab-launch-shape.png");
const s = readEdges();

// Official same-direction launch wedge (from the earlier 2020 pixel scan,
// which the user's own annotated comparison image called "correct ramp").
const OFFICIAL_LAUNCH = {
  top: [[150, 423], [200, 409], [400, 350], [425, 391]],
  bottom: [[150, 423], [225, 451], [400, 416], [425, 413]],
};

const IMAGE_TOP = s.top;
const drawBand = (top, bottom) => {
  const pts = [...top, ...bottom.slice().reverse()].map(([x, y]) => `${x},${y - IMAGE_TOP}`);
  return pts.join(" ");
};

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2 });
    const official = "data:image/png;base64," + fs.readFileSync(path.join(IMG, "official-musasabi-top.png")).toString("base64");
    const cell = (label, launchTop, launchBottom, color) => `
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">${label}</div>
        <div style="position:relative;width:1014px;height:165px;overflow:hidden">
          <img src="${official}" style="position:absolute;left:0;top:-${IMAGE_TOP}px;width:1400px;max-width:none">
          <svg viewBox="0 0 1014 165" style="position:absolute;left:0;top:0;width:1014px;height:165px">
            <polygon points="${drawBand(launchTop, launchBottom)}" fill="${color}" fill-opacity=".38" stroke="${color}" stroke-width="2"/>
          </svg>
        </div>
      </section>`;
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
      <div style="padding:16px 22px 6px;font-size:19px;font-weight:700">左半起跳段 · 两种方案对比（请选择）</div>
      <div style="padding:0 22px 12px;font-size:13px;color:#555">底图=田宫 2020 官方俯视。橙=左半起跳段候选，蓝=当前落地段（右半保持不动）。</div>
      <div style="padding:0 22px 22px;display:flex;flex-direction:column;gap:14px">
        ${cell("A · 当前：右半落地段的中心对称镜像（坡唇严格正对，和=749）", s.launchTop, s.launchBottom, "#e8791f")}
        ${cell("B · 官方俯视同向短楔形（更贴官方图左半白块，但不再是镜像）", OFFICIAL_LAUNCH.top, OFFICIAL_LAUNCH.bottom, "#e8791f")}
      </div>
    </body></html>`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: OUT, fullPage: true });
    console.log(JSON.stringify({ out: OUT }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
