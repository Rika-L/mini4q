/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * 把昆仑四驱小程序解包出的 define(...) 模块机械转换成 ES 模块（仅本工程内部使用）。
 * 主要替换模块外壳与 require 调用；PATCHES 中记录本工程必须的兼容性补丁，重新导入时会自动重复应用。
 * 不要手工修改 src/kunlun 下的生成文件，改动应写在这里。
 *
 * 用法：
 *   node tools/import-kunlun.cjs <解包目录>/pretty <输出目录>/src/kunlun
 * 解包目录中的 pretty/ 目录由本项目此前的解包流程生成，不在仓库内。
 */
const fs = require("node:fs");
const path = require("node:path");

const [srcArg, outArg] = process.argv.slice(2);
if (!srcArg || !outArg) {
  console.error("usage: node tools/import-kunlun.cjs <pretty-dir> <src/kunlun-dir>");
  process.exit(1);
}
const srcDir = path.resolve(srcArg);
const outDir = path.resolve(outArg);
fs.mkdirSync(outDir, { recursive: true });

/** 源文件（相对于 pretty/）→ 输出文件名 */
const FILES = {
  "packages__track__data__track-database.js": "track-database.js",
  "packages__track__data__track-database-geometry.js": "track-database-geometry.js",
  "packages__track__data__track-database-runtime.js": "track-database-runtime.js",
  "packages__track__data__track-database-colors.js": "track-database-colors.js",
  "packages__track__data__track-module-catalog.js": "track-module-catalog.js",
  "packages__track__data__track-geometry.js": "track-geometry.js",
  "packages__track__data__track-scene.js": "track-scene.js",
  "packages__track__data__track-road-print.js": "track-road-print.js",
  "packages__track__data__track-road-print-glyphs.js": "track-road-print-glyphs.js",
  "packages__track__data__track-start-arrow.js": "track-start-arrow.js",
  "packages__track__data__track-crossover-visual.js": "track-crossover-visual.js",
  "packages__track__pages__designer__canvas.js": "canvas-renderer.js",
};

/**
 * 重新导入时需要重复应用的兼容性补丁。
 * 昆仑原版在 visual.previewYaw 已设置后仍会重新自动选角，使外部无法控制视角；
 * 这里让显式 visual.previewYaw 作为最终角度，未传入时仍保持原版自动取景。
 */
const PATCHES = {
  // 昆仑 2D/3D 画法都用 track-database-colors 的 surfaceColor 取色。
  // 暴露一个可选注入点，让编辑器能把取色统一到自己的全局高度色，
  // 同时给 3D 场景补上模块入口的世界基准高度（原版只看模块局部高度 + originZ）。
  "track-database-colors.js": [
    {
      from: "}module.exports={\n  surfaceColor:function(a,n,F){",
      to: "}module.exports={\n  projectHeightColor:null,\n  surfaceColor:function(a,n,F){",
    },
  ],
  "track-scene.js": [
    {
      from: ":M(c,et,(_-.5)/(r.left.length-1));",
      // et 已含 c.originZ，只有模块被垫到高于自身基准时才补差值；瀑布坡在赛道 450mm 处
      // 补偿为 0，保持 450→0 的下坡渐变，不会从 900mm 的紫色档起色
      to: ":z.projectHeightColor?z.projectHeightColor(et+Math.max(0,u.inlet.z/.12-c.originZ),c,et,(_-.5)/(r.left.length-1)):M(c,et,(_-.5)/(r.left.length-1));",
    },
    {
      // 横坡件的 3D 几何被 visualBank 展平后整体倾斜，颜色应取这段道路的真实视觉高度
      // （mesh 顶点 z），而不是数据库里按车道横向倾斜的建模高度；否则 Canvas 会显示内外侧色带，
      // 与 2D 标准足迹的整体高度场不一致。这里先把 et 扣掉世界基准补偿，后面统一的
      // et + Math.max(0, inlet - originZ) 仍得到正确海拔；家族色不注入高度色，保持昆仑原样。
      from: "et=(s.left[$].z+s.left[_].z+s.right[_].z+s.right[$].z)/4/.12+c.originZ,",
      to: "et=(z.projectHeightColor&&u.visualBank&&/^bank-(?:straight|curve)-(?:20|30|45|60)$/.test(u.catalogId)?(tt[0].z+tt[1].z+tt[2].z+tt[3].z)/4/.12-Math.max(0,u.inlet.z/.12-c.originZ):(s.left[$].z+s.left[_].z+s.right[_].z+s.right[$].z)/4/.12+c.originZ),",
    },
  ],
  "canvas-renderer.js": [
    {
      from: "if(o.moduleCount>2)for(var m=-1,g=-85;",
      to: "if(o.moduleCount>2&&null==o.previewYaw)for(var m=-1,g=-85;",
    },
    // 2D 网格由我们编辑器的「显示网格」开关控制，昆仑原版始终绘制。
    {
      from: 'a.strokeStyle="#e8edf3",a.lineWidth=.7;\nvar F=',
      to: 'a.strokeStyle="#e8edf3",a.lineWidth=.7;\nif(!1!==M.showGrid){\nvar F=',
    },
    {
      from: "a.stroke();\nvar N,q=new Set(",
      to: "a.stroke()}\nvar N,q=new Set(",
    },
  ],
};

for (const [source, output] of Object.entries(FILES)) {
  const raw = fs.readFileSync(path.join(srcDir, source), "utf8");
  const header = raw.match(/^define\("[^"]+",function\(require,module,exports,[^{]*\{/);
  const end = raw.search(/\}\s*,\s*\{\s*isPage:false/);
  if (!header || end < 0) throw new Error(`unexpected module wrapper: ${source}`);
  let body = raw.slice(header[0].length, end).replace(/\}\s*$/, "");

  const localModules = new Map();
  const replaceRequire = (full, id) => {
    if (id.includes("@babel/runtime")) return `_babel.${id.split("/").pop()}`;
    const target = path.basename(id).replace(/\.js$/, "");
    if (!localModules.has(target)) localModules.set(target, `__req_${localModules.size}`);
    return `${localModules.get(target)}()`;
  };
  body = body.replace(/require\("([^"]+)"\)/g, replaceRequire);

  for (const patch of PATCHES[output] ?? []) {
    if (!body.includes(patch.from)) throw new Error(`patch target missing in ${source}: ${patch.from}`);
    body = body.replace(patch.from, patch.to);
  }

  const imports = [...localModules].map(([module, accessor]) => {
    const file = Object.values(FILES).find((f) => path.basename(f, ".js") === module) || `${module}.js`;
    const ident = `_ns_${module.replace(/[^A-Za-z0-9_$]/g, "_")}`;
    return `import * as ${ident} from "./${file}";\nconst ${accessor} = () => ${ident}.default;`;
  });
  const out = [
    "/* eslint-disable */",
    "// @ts-nocheck",
    `// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：${source}`,
    'import * as _babel from "./babel-helpers";',
    ...imports,
    "const module = { exports: {} };",
    "const exports = module.exports;",
    body,
    "export default module.exports;",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(outDir, output), out);
  console.log(`${source} -> ${output} (${out.length} bytes)`);
}
console.log(`generated ${Object.keys(FILES).length} modules into ${outDir}`);
