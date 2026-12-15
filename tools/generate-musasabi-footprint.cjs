const fs = require("node:fs");
const path = require("node:path");
const UNITS_PER_MM = 0.12;
const specSrc = fs.readFileSync(path.join(__dirname, "..", "src", "core", "catalog", "musasabi-spec.ts"), "utf8");
const specNum = (key) => {
  const match = specSrc.match(new RegExp("\\b" + key + ":\\s*(-?[\\d.]+)"));
  if (!match) throw new Error("musasabi-spec.ts 缺少常量 " + key);
  return Number(match[1]);
};
const specEdges = (key, objName) => {
  const re = new RegExp(objName + "\\s*=\\s*\\{([\\s\\S]*?)\\n\\}\\s+as\\s+const;");
  const object = specSrc.match(re);
  if (!object) throw new Error("musasabi-spec.ts 缺少顶点对象 " + objName);
  const match = object[1].match(new RegExp(key + ":\\s*(\\[(?:\\s*\\[[^\\]]*\\]\\s*,?)+\\])"));
  if (!match) throw new Error("musasabi-spec.ts 缺少顶点 " + key);
  return JSON.parse(match[1]);
};
const ROAD_WIDTH_MM = specNum("roadWidthMm");
const LENGTH_MM = specNum("lengthMm");
const PEAK_MM = specNum("peakMm");
const SAMPLES = 96;
const HALF_WIDTH = (ROAD_WIDTH_MM * UNITS_PER_MM) / 2;
const LANE_WIDTH = (ROAD_WIDTH_MM / 5) * UNITS_PER_MM;
const SPAN = LENGTH_MM * UNITS_PER_MM;
const IMG_SPAN = specNum("imageSpan"), IMG_TOP = specNum("imageTop"), IMG_BOTTOM = specNum("imageBottom");
const toT = (px) => px / IMG_SPAN;
const toY = (py) => -HALF_WIDTH + ((py - IMG_TOP) / (IMG_BOTTOM - IMG_TOP)) * 2 * HALF_WIDTH;
const linear = (u) => Math.max(0, Math.min(1, u));
function edgeY(edge, px) {
  if (px <= edge[0][0]) return edge[0][1];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i-1], b = edge[i];
    if (px <= b[0]) return a[1] + ((px - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return edge[edge.length-1][1];
}
// 两条坡道的边线都直接来自官方俯视逐像素扫描。
const launchTop = specEdges("launchTop", "MUSASABI_EDGES");
const launchBottom = specEdges("launchBottom", "MUSASABI_EDGES");
const landTop = specEdges("landTop", "MUSASABI_EDGES");
const landBottom = specEdges("landBottom", "MUSASABI_EDGES");
function band(topEdge, bottomEdge, pxStart, pxEnd, zFrom, zTo) {
  const left = [], right = [];
  const samples = [pxStart, pxEnd];
  for (let index = 0; index <= SAMPLES; index++) {
    const px = index / SAMPLES * IMG_SPAN;
    if (px > pxStart && px < pxEnd) samples.push(px);
  }
  samples.sort((a, b) => a - b);
  for (const px of samples) {
    const t = px / IMG_SPAN;
    const u = linear((px - pxStart) / (pxEnd - pxStart));
    const z = (zFrom + (zTo - zFrom) * u) * UNITS_PER_MM;
    left.push([SPAN*t, toY(edgeY(topEdge,px)), z]);
    right.push([SPAN*t, toY(edgeY(bottomEdge,px)), z]);
  }
  return { left, right };
}
const landStart = specNum("landStartPx"), landEnd = specNum("landEndPx");
const launchStart = specNum("launchStartPx"), launchEnd = specNum("launchEndPx");
const launch = band(launchTop, launchBottom, launchStart, launchEnd, 0, PEAK_MM);
const landing = band(landTop, landBottom, landStart, landEnd, PEAK_MM, 0);
const LANCH_S = toT(launchStart), LANCH_E = toT(launchEnd), LAND_S = toT(landStart), LAND_E = toT(landEnd);
const laneEdges = Array.from({ length: 6 }, (_, i) => -HALF_WIDTH + i * LANE_WIDTH);
const byX = (arr, x) => arr.find((p) => Math.abs(p[0]-x) < SPAN/SAMPLES) ?? null;
const lanes = Array.from({ length: 5 }, (_, lane) => {
  const left = [], right = [];
  for (let index = 0; index <= SAMPLES; index++) {
    const t = index/SAMPLES, x = SPAN*t;
    const l = byX(launch.left,x), lr = byX(launch.right,x);
    const d = byX(landing.left,x), dr = byX(landing.right,x);
    left.push(l ?? d ?? [x, laneEdges[lane], 0]);
    right.push(lr ?? dr ?? [x, laneEdges[lane+1], 0]);
  }
  return { left, right };
});
const elevation = Array.from({ length: SAMPLES+1 }, (_, index) => {
  const t = index/SAMPLES;
  if (t < LANCH_S || t > LAND_E) return { t, z: 0 };
  if (t <= LANCH_E) return { t, z: PEAK_MM*linear((t-LANCH_S)/(LANCH_E-LANCH_S)) };
  if (t < LAND_S) return { t, z: PEAK_MM };
  return { t, z: PEAK_MM*(1-linear((t-LAND_S)/(LAND_E-LAND_S))) };
});
const footprint = {
  kunlunId: "musasabi-changer", kind: "changer", key: "musasabi-changer",
  peak: PEAK_MM, delta: 0, originZ: 0, heightColor: true, heightPalette: "orange",
  inlet: { x:0,y:0,z:0,heading:0 }, outlet: { x:SPAN,y:0,z:0,heading:0 }, lanes,
};
const file = path.join(__dirname, "..", "src", "core", "catalog", "footprints.json");
const data = JSON.parse(fs.readFileSync(file, "utf8"));
data["musasabi-changer"] = footprint;
fs.writeFileSync(file, JSON.stringify(data));
console.log(`footprints: ${Object.keys(data).length}, lanes: ${lanes.length}, elevation: ${elevation.length}`);
