// 从权威规格直接读取起跳边和落地边（官方俯视逐像素扫描）。
const fs = require("node:fs");
const path = require("node:path");
const SPEC_PATH = path.join(__dirname, "..", "..", "src", "core", "catalog", "musasabi-spec.ts");
function readEdges() {
  const src = fs.readFileSync(SPEC_PATH, "utf8");
  const num = (key) => {
    const match = src.match(new RegExp("\\b" + key + ":\\s*(-?[\\d.]+)"));
    if (!match) throw new Error("无法读取 MUSASABI." + key);
    return Number(match[1]);
  };
  const objRe = /MUSASABI_EDGES\s*=\s*\{([\s\S]*?)\n\}\s+as\s+const;/;
  const object = src.match(objRe);
  if (!object) throw new Error("无法读取 MUSASABI_EDGES");
  const edge = (key) => {
    const match = object[1].match(new RegExp("\\b" + key + ":\\s*(\\[(?:\\s*\\[[^\\]]*\\]\\s*,?)+\\])"));
    if (!match) throw new Error("无法读取 MUSASABI_EDGES." + key);
    return JSON.parse(match[1]);
  };
  const span = num("imageSpan"), top = num("imageTop"), bottom = num("imageBottom");
  const landStart = num("landStartPx"), landEnd = num("landEndPx");
  return {
    launchTop: edge("launchTop"), launchBottom: edge("launchBottom"),
    landTop: edge("landTop"), landBottom: edge("landBottom"),
    launchStart: num("launchStartPx"), launchEnd: num("launchEndPx"),
    landStart, landEnd, span, top, bottom,
  };
}
module.exports = { readEdges };
