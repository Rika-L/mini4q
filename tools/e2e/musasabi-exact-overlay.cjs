const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const ROOT = "E:/mini4qu";
const OFFICIAL = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const OUT = path.join(ROOT, "tools/e2e/artifacts/musasabi-exact-overlay.png");

// 从唯一权威规格读取，不在脚本里重复硬编码顶点。
const { readEdges } = require("./musasabi-spec-reader.cjs");
const { launchTop, launchBottom, landTop, landBottom } = readEdges();

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1100, height: 500 }, deviceScaleFactor: 1 });
  const dataUrl = "data:image/png;base64," + fs.readFileSync(OFFICIAL).toString("base64");
  await page.setContent(
    `<body style="margin:0;background:#fff">
      <div style="font:14px sans-serif;padding:6px;background:#fff">Blue=landing source polygon fitted to official top view; red=mirrored launch (mirror counterpart, not expected to match the official left crop)</div>
      <img id="official" src="${dataUrl}" style="position:absolute;left:0;top:30px;clip-path:inset(280px 0 0 0);width:1014px;height:auto;display:none">
      <canvas id="c" width="1014" height="180" style="display:block"></canvas>
    </body>`,
  );
  await page.evaluate(
    ({ launchTop, launchBottom, landTop, landBottom }) => {
      const canvas = document.getElementById("c");
      const ctx = canvas.getContext("2d");
      const cropY = 280;
      const image = document.getElementById("official");
      ctx.drawImage(image, 0, cropY, 1014, 180, 0, 0, 1014, 180);
      const drawBand = (top, bottom, stroke) => {
        ctx.beginPath();
        top.forEach(([x, y], index) => {
          if (index === 0) ctx.moveTo(x, y - cropY);
          else ctx.lineTo(x, y - cropY);
        });
        for (let index = bottom.length - 1; index >= 0; index--) {
          const [x, y] = bottom[index];
          ctx.lineTo(x, y - cropY);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 200, 0, 0.28)";
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
      };
      drawBand(launchTop, launchBottom, "#ff2d2d");
      drawBand(landTop, landBottom, "#00b7ff");
    },
    { launchTop, launchBottom, landTop, landBottom },
  );

  await page.locator("canvas").screenshot({ path: OUT });

  await browser.close();
  console.log(JSON.stringify({ out: OUT }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
