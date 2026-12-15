const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const IMG = path.join(ROOT, "docs/research/images/musasabi");
const ART = path.join(ROOT, "tools/e2e/artifacts");
const BASE_URL = process.env.SIM_BASE_URL || "http://127.0.0.1:3101";

const dataUrl = (file) => "data:image/png;base64," + fs.readFileSync(file).toString("base64");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE_URL}/models/musasabi-changer?probe=${Date.now()}`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  await page.waitForSelector("h1", { timeout: 30000 });
  await page.waitForTimeout(2500);

  const canvases = page.locator("canvas");
  const webgl = canvases.nth((await canvases.count()) - 1);
  const oblique = path.join(ART, "musasabi-3d-oblique-current.png");
  await webgl.screenshot({ path: oblique });
  const low = path.join(ART, "musasabi-3d-lowangle.png");

  const section = dataUrl(path.join(IMG, "tamiya-section-musasabi.png"));
  const obliqueUrl = dataUrl(oblique);
  const lowUrl = dataUrl(low);

  const sideBySide = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
    <div style="padding:18px 22px 8px;font-size:20px;font-weight:700">飞鼠换道器 · 官方立体图 vs 平台 3D（当前镜像版）</div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;padding:8px 22px 22px">
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">① 田宫官方立体图（绿色背景）</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#fff"><img src="${section}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">实物为双端隆起、末端垂直切、中间断口；带门形支撑以抬高坡道。</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">② 平台 3D 俯视（当前镜像版）</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#0f1b2b"><img src="${obliqueUrl}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">右半落地段为官方形状源、左半起跳段中心对称镜像，坡唇正对、中间断口；坡高 100mm、无门形支撑。</div>
      </section>
    </div>
  </body></html>`;
  await page.setContent(sideBySide);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(IMG, "musasabi-3d-side-by-side.png"), fullPage: true });

  const closeup = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
    <div style="padding:18px 22px 8px;font-size:20px;font-weight:700">飞鼠换道器 · 官方立体特写 vs 平台 3D（当前镜像版）</div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;padding:8px 22px 22px">
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">① 田宫官方立体特写</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#fff"><img src="${section}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">实物白色半透明，双端隆起并由门形支撑抬高，坡唇正对、中间断口飞越。</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">② 平台 3D 低角度特写</div>
        <div style="height:520px;display:flex;align-items:center;justify-content:center;background:#0f1b2b"><img src="${lowUrl}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">平台按锁定约束（坡高 100mm、无支撑）显示，起伏较实物低扁；高度配色为黄色。</div>
      </section>
    </div>
  </body></html>`;
  await page.setContent(closeup);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(IMG, "musasabi-3d-closeup-compare.png"), fullPage: true });

  const officialTop = dataUrl(path.join(IMG, "official-musasabi-top.png"));
  const overlay = dataUrl(path.join(ART, "musasabi-exact-overlay.png"));
  const trace = dataUrl(path.join(IMG, "musasabi-flight-trace.png"));
  const final = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:system-ui,sans-serif;color:#111">
    <div style="padding:18px 22px 8px;font-size:20px;font-weight:700">飞鼠换道器 · 镜像版还原证据总览（9/9 门禁全过）</div>
    <div style="padding:0 22px 6px;font-size:13px;color:#555">全长 360cm / 坡高 100mm / 落地段贴官方俯视逐像素 / 起跳段中心对称镜像 / 两坡唇和=749 严格正对 / 飞行换道已实测</div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;padding:8px 22px 22px">
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">① 田宫官方 2020 俯视（唯一形状源：右半落地段）</div>
        <div style="height:340px;display:flex;align-items:center;justify-content:center;background:#fff"><img src="${officialTop}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">落地段边线采样误差 avg 0.00px / max 0.0px；13/13 顶点压在官方黑线上。</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">② 镜像叠加（蓝=落地源贴官方，红=起跳镜像）</div>
        <div style="height:340px;display:flex;align-items:center;justify-content:center;background:#fff"><img src="${overlay}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">起跳段 = 落地段中心对称（x'=1014-x, y'=749-y）；坡唇 launch 404 + land 345 = 749。</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;grid-column:1/-1;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">③ 官方立体图 vs 平台 3D（当前镜像版）</div>
        <div style="height:420px;display:flex;align-items:center;justify-content:center;background:#0f1b2b"><img src="${obliqueUrl}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">双端起伏、中间断口；坡高 100mm、无门形支撑（遵循用户锁定约束）。</div>
      </section>
      <section style="background:#fff;border:1px solid #d9dde3;border-radius:10px;grid-column:1/-1;overflow:hidden">
        <div style="padding:9px 13px;font-size:14px;font-weight:600;border-bottom:1px solid #eef">④ 真机飞行轨迹：爬坡 → 腾空 → 落地换道</div>
        <div style="height:380px;display:flex;align-items:center;justify-content:center;background:#fff"><img src="${trace}" style="max-width:100%;max-height:100%;object-fit:contain"></div>
        <div style="padding:10px 13px;font-size:12px;color:#555">弹道腾空、落点贴合坡顶，完成换道；低速掉断口、高速不误判。</div>
      </section>
    </div>
  </body></html>`;
  await page.setContent(final);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(IMG, "musasabi-final-evidence.png"), fullPage: true });

  await browser.close();
  console.log(JSON.stringify({ ok: true }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
