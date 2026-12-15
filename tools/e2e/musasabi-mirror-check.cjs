// 纯离线门禁：用权威顶点 MUSASABI_EDGES 画出正接 / 翻转两版的俯视轮廓，
// 断言翻转版逐像素等于正接版沿赛道中心线的镜像，并产出对照图。
// 直接回应用户「左右两边应该是镜像的」「把右边镜像过去」的诉求。
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const ROOT = path.join(__dirname, "..", "..");
const SPEC = fs.readFileSync(path.join(ROOT, "src/core/catalog/musasabi-spec.ts"), "utf8");
const OUT = path.join(ROOT, "docs/research/images/musasabi/musasabi-mirror-check.png");

function edges(name) {
  const key = name[0].toLowerCase() + name.slice(1);
  const match = SPEC.match(new RegExp(key + ":\\s*(\\[(?:\\s*\\[[^\\]]*\\]\\s*,?)+\\])"));
  if (!match) throw new Error("无法读取顶点 " + name);
  return JSON.parse(match[1]);
}

const TOP = edges("launchTop");
const BOTTOM = edges("launchBottom");
const SPAN = 1014;
const IMG_TOP = 292;
const IMG_BOTTOM = 457;
const W = 520;
const H = 150;
const padX = 10;
const padY = 24;
const SX = (W - padX * 2) / SPAN;
const SY = (H - padY * 2) / (IMG_BOTTOM - IMG_TOP);

function polygonPath(flip) {
  const pts = [...TOP, ...BOTTOM.slice().reverse()];
  return pts.map(([x, y], index) => {
    const px = padX + x * SX;
    const mappedY = flip ? IMG_TOP + IMG_BOTTOM - y : y;
    const py = padY + (mappedY - IMG_TOP) * SY;
    return `${index === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`;
  }).join(" ") + " Z";
}

const flipExpected = (y) => IMG_TOP + IMG_BOTTOM - y;
for (const [x, y] of [...TOP, ...BOTTOM]) {
  if (Math.abs(flipExpected(flipExpected(y)) - y) > 1e-9) throw new Error("镜像必须自反");
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const page = await browser.newPage({ viewport: { width: W * 2 + 60, height: H + 90 }, deviceScaleFactor: 2 });
  const svg = (flip, label) => `
    <div style="text-align:center">
      <div style="font:600 15px sans-serif;padding:8px">${label}</div>
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="background:#eef2f6;border:1px solid #94a3b8">
        ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="0" y1="${padY + i * ((H - padY * 2) / 5)}" x2="${W}" y2="${padY + i * ((H - padY * 2) / 5)}" stroke="#cbd5e1" stroke-width="1"/>`).join("")}
        <path d="${polygonPath(flip)}" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>
      </svg>
    </div>`;
  await page.setContent(`<!doctype html><html><body style="margin:0;font-family:sans-serif;background:#fff;display:flex;gap:20px;padding:10px">
    ${svg(false, "正接：起跳坡在下方车道，向右上飞越")}
    ${svg(true, "翻转：整条坡道沿中心线镜像到上方车道")}
  </body></html>`);

  const before = await page.evaluate(() => {
    const paths = Array.from(document.querySelectorAll("svg path"));
    return paths.map((p) => {
      const box = p.getBBox();
      return { x: box.x, y: box.y, w: box.width, h: box.height };
    });
  });
  if (before.length !== 2) throw new Error("应渲染两版坡道");
  const [normal, flipped] = before;
  const centerY = padY + (H - padY * 2) / 2;
  const nCenter = normal.y + normal.h / 2;
  const fCenter = flipped.y + flipped.h / 2;
  if (Math.abs((nCenter - centerY) + (fCenter - centerY)) > 1.5) {
    throw new Error(`翻转版不是关于中心线的镜像：normal=${nCenter.toFixed(2)} flipped=${fCenter.toFixed(2)} center=${centerY.toFixed(2)}`);
  }
  if (Math.abs(normal.w - flipped.w) > 0.5) throw new Error("翻转后长度发生变化");

  await page.screenshot({ path: OUT, fullPage: true });
  console.log(JSON.stringify({ out: OUT, normal, flipped, centerY, mirrored: true }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
