// Strict audit: for each spec vertex, report which dark-line run it lands on,
// so a vertex accidentally sitting on a lane line (instead of the ramp edge)
// can no longer be reported as 0px by the "nearest dark pixel" shortcut.
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = path.join(__dirname, "..", "..");
const img = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(img).toString("base64");
const s = readEdges();

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage();
    await page.setContent(`<img id="i" src="${dataUrl}">`);
    await page.waitForFunction(() => document.getElementById("i").complete);
    const runsByColumn = await page.evaluate(() => {
      const im = document.getElementById("i");
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const dark = (x, y) => {
        const k = (y * c.width + x) * 4;
        return d[k] < 120 && d[k + 1] < 120 && d[k + 2] < 120;
      };
      const out = {};
      for (let px = 120; px <= 900; px++) {
        const runs = [];
        let start = -1;
        for (let y = 280; y <= 470; y++) {
          if (dark(px, y)) {
            if (start < 0) start = y;
          } else if (start >= 0) {
            runs.push([start, y - 1]);
            start = -1;
          }
        }
        if (start >= 0) runs.push([start, 470]);
        out[px] = runs;
      }
      return out;
    });

    let missing = 0;
    const report = (label, edge) => {
      console.log(`\n=== ${label} ===`);
      for (const [px, py] of edge) {
        const runs = runsByColumn[px] || [];
        const containing = runs.find(([a, b]) => py >= a - 2 && py <= b + 2);
        const tag = containing
          ? `run[${containing[0]}..${containing[1]}]`
          : `NO-RUN (nearest ends ${JSON.stringify(runs)})`;
        if (!containing) missing++;
        console.log(`  (${px},${py}) -> ${tag}`);
      }
    };
    report("landTop", s.landTop);
    report("landBottom", s.landBottom);
    console.log(`\n未落在黑线区间的顶点: ${missing}`);
    if (missing > 0) throw new Error(`${missing} 个顶点未落在官方坡道黑线区间`);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
