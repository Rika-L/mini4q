/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * 从昆仑解包代码导出五轨零件规格，生成 src/core/catalog/kunlun-piece-data.json。
 * 只导出与本工程目录对齐需要的字段；完整轮廓数据已经内置到 src/jiangmen/data/catalog.json。
 *
 * 用法：node tools/import-kunlun-data.cjs <解包目录>/pretty <输出 JSON 路径>
 */
const fs = require("node:fs");
const path = require("node:path");

const [srcArg, outArg] = process.argv.slice(2);
if (!srcArg || !outArg) {
  console.error("usage: node tools/import-kunlun-data.cjs <pretty-dir> <output.json>");
  process.exit(1);
}
const dir = path.resolve(srcArg);
const cache = {};
const helpers = {
  slicedToArray: (a) => Array.from(a),
  toConsumableArray: (a) => Array.from(a),
  objectSpread2: Object.assign,
  createForOfIteratorHelper: (a) => {
    const list = a == null ? [] : Array.from(a);
    let i = 0;
    return { s() { i = 0 }, n() { return { value: list[i], done: ++i > list.length } }, e(e) { throw e }, f() {} };
  },
  defineProperty: (o, k, v) => (Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: true }), o),
  typeof: (v) => typeof v,
  Objectentries: Object.entries,
  Arrayincludes: (a, v) => a.includes(v),
};
function load(name) {
  if (cache[name]) return cache[name].exports;
  const raw = fs.readFileSync(path.join(dir, `packages__track__data__${name}.js`), "utf8");
  const head = raw.match(/^define\("[^"]+",function\(require,module,exports,[^{]*\{/)[0];
  const body = raw.slice(head.length, raw.search(/\}\s*,\s*\{\s*isPage:false/)).replace(/\}\s*$/, "");
  const mod = { exports: {} };
  cache[name] = mod;
  new Function("require", "module", "exports", body)(
    (id) => (id.includes("@babel/runtime") ? helpers[id.split("/").pop()] : load(path.basename(id).replace(/\.js$/, ""))),
    mod,
    mod.exports,
  );
  return mod.exports;
}
const runtime = load("track-database-runtime");
const catalog = runtime.resolveCatalog(runtime.catalog, 5);
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const out = {};
for (const [id, def] of Object.entries(catalog)) {
  const shape = def.databaseShape;
  out[id] = {
    db: def.databaseId,
    label: def.label,
    cat: def.category,
    lenMm: def.lengthMm,
    widMm: def.dimensions?.widthMm,
    trackMm: def.trackLengthMm,
    kind: shape.kind,
    angle: shape.angle,
    peak: shape.peak,
    delta: shape.delta,
    out: [round(def.outlet.x / runtime.UNITS_PER_MM), round(def.outlet.y / runtime.UNITS_PER_MM), shape.angle],
    // 毫米；97 个等距采样点
    elev: def.elevation.map((e) => round(e.z / runtime.UNITS_PER_MM)),
  };
}
fs.writeFileSync(path.resolve(outArg), `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${Object.keys(out).length} pieces to ${outArg}`);
