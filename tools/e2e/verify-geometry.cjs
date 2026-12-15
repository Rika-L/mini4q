// Official two-half geometry gate (B2):
//   - launch (left half) is pixel-scanned from the official short wedge, continuous with the lower road edge
//   - landing (right half) is pixel-scanned from the official parallelogram
//   - the two ramp lips are approximately face-to-face for the flying lane change
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const { readEdges } = require("./musasabi-spec-reader.cjs");

const ROOT = path.join(__dirname, "..", "..");
const IMG = path.join(ROOT, "docs/research/images/musasabi/official-musasabi-top.png");
const dataUrl = "data:image/png;base64," + fs.readFileSync(IMG).toString("base64");
const s = readEdges();
const edgeY = (edge, px) => {
  if (px <= edge[0][0]) return edge[0][1];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1], b = edge[i];
    if (px <= b[0]) return a[1] + ((px - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return edge[edge.length - 1][1];
};

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  try {
    const page = await browser.newPage();
    await page.setContent(`<img id="i" src="${dataUrl}">`);
    await page.waitForFunction(() => document.getElementById("i").complete);
    const launchCols = [140,150,160,180,200,220,250,280,300,330,360,390,400,425];
    const landCols = [550,575,600,625,650,675,700,725,750,775,800,825,850,860];
    const cols = [...launchCols, ...landCols];
    const runsByColumn = await page.evaluate((columns) => {
      const img = document.getElementById("i");
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const dark = (x, y) => { const i=(y*c.width+x)*4; return d[i]<120&&d[i+1]<120&&d[i+2]<120; };
      const out = {};
      for (const px of columns) {
        const runs = []; let start=-1;
        for (let y=280;y<=470;y++){ if(dark(px,y)){if(start<0)start=y;} else if(start>=0){runs.push([start,y-1]);start=-1;} }
        if(start>=0)runs.push([start,470]);
        out[px]=runs;
      }
      return out;
    }, cols);

    const scan = (name, labels, columns) => {
      let sum=0, cnt=0, max=0;
      for (const px of columns) {
        const runs=(runsByColumn[px]||[]).slice().sort((a,b)=>a[0]-b[0]);
        if(!runs.length) continue;
        for (const edge of labels) {
          const actual=edgeY(edge,px);
          const err=runs.reduce((best,run)=>{const a=run[0],b=run[1];const d=(actual>=a&&actual<=b)?0:Math.min(Math.abs(actual-a),Math.abs(actual-b));return Math.min(best,d);},Infinity);
          sum+=err;cnt++;max=Math.max(max,err);
        }
      }
      console.log(name+" edge vs official: avg="+(sum/cnt).toFixed(2)+"px max="+max.toFixed(1)+"px");
      if(sum/cnt>2||max>6) throw new Error(name+" edge drifts from official top view");
    };
    scan("launch", [s.launchTop, s.launchBottom], launchCols);
    scan("landing", [s.landTop, s.landBottom], landCols);
    console.log("[OK] both halves pixel-locked to official top view (B2 shapes)");

    const launchLip=(edgeY(s.launchTop,s.launchEnd)+edgeY(s.launchBottom,s.launchEnd))/2;
    const landLip=(edgeY(s.landTop,s.landStart)+edgeY(s.landBottom,s.landStart))/2;
    const lipSum=launchLip+landLip;
    console.log("lips center y: launch="+launchLip.toFixed(0)+" land="+landLip.toFixed(0)+" | sum="+lipSum.toFixed(0)+" (official≈749)");
    if(Math.abs(lipSum-749)>6) throw new Error("lips not face-to-face");
    console.log("[OK] two ramp lips approximately face-to-face (official offsets)");

    if(s.launchStart!==140||s.launchEnd!==425) throw new Error("launch interval should be official 140..425");
    if(s.landStart!==550||s.landEnd!==860) throw new Error("landing interval should be official 550..860");
    console.log("[OK] launch interval 140..425 and landing interval 550..860 match official scan");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});

