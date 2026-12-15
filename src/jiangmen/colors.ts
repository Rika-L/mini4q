/**
 * 路面取色表与插值实现。
 * 取色分支、色表和插值顺序保持稳定，行为差异由对比测试约束。
 */
import { clamp01 } from "@/lib/math";
import { byteToHex, hexToRgb } from "@/lib/color";

export interface SurfaceShape {
  key?: string;
  kind?: string;
  color?: string;
  heightColor?: boolean;
  heightPalette?: string;
  peak?: number;
  originZ?: number;
}

export type ProjectHeightColor = (
  worldZMm: number,
  shape: SurfaceShape,
  localZMm: number,
  t: number,
) => string;

const HEIGHT_TABLE: Array<[number, string]> = [
  [0, "#F6F5F0"],
  [75, "#65A5EF"],
  [150, "#E4D85B"],
  [300, "#EEA154"],
  [450, "#CBB3ED"],
];
const LAST_HEIGHT_COLOR = HEIGHT_TABLE[HEIGHT_TABLE.length - 1]![1];
const HEIGHT_TABLE_COUNT = HEIGHT_TABLE.length;

/** 十六进制颜色的 RGB 三元组缓存：色板是有限常量集，避免每次插值重复 parseInt */
const rgbCache = new Map<string, [number, number, number]>();
function rgbOf(hex: string): [number, number, number] {
  let cached = rgbCache.get(hex);
  if (!cached) {
    cached = hexToRgb(hex);
    rgbCache.set(hex, cached);
  }
  return cached;
}

/** 颜色插值：按 16 进制通道线性插值。缓存解析结果后输出与逐通道 parseInt 版本逐字符一致 */
const MIX_CACHE_LIMIT = 4096;
const mixCache = new Map<string, string>();
export function mix(from: string, to: string, ratio: number): string {
  const safeRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  // 颜色可能来自外部注入的高度着色回调；非字符串按黑/白回退，
  // 否则缓存键里的 .length 与后续 slice 会抛 TypeError 中断场景构建。
  const safeFrom = typeof from === "string" ? from : "#000000";
  const safeTo = typeof to === "string" ? to : "#FFFFFF";
  const key = `${safeFrom.length}\u0000${safeFrom}\u0000${safeTo}\u0000${safeRatio}`;
  const cached = mixCache.get(key);
  if (cached !== undefined) return cached;
  const a = rgbOf(safeFrom);
  const b = rgbOf(safeTo);
  const result = `#${byteToHex(a[0] * (1 - safeRatio) + b[0] * safeRatio)}${byteToHex(a[1] * (1 - safeRatio) + b[1] * safeRatio)}${byteToHex(a[2] * (1 - safeRatio) + b[2] * safeRatio)}`;
  if (mixCache.size >= MIX_CACHE_LIMIT) {
    const oldest = mixCache.keys().next().value;
    if (oldest !== undefined) mixCache.delete(oldest);
  }
  mixCache.set(key, result);
  return result;
}

function paletteColor(value: number): string {
  for (let index = 1; index < HEIGHT_TABLE_COUNT; index++) {
    const entry = HEIGHT_TABLE[index]!;
    const limit = entry[0];
    if (value <= limit) {
      const previous = HEIGHT_TABLE[index - 1]!;
      return mix(previous[1], entry[1], clamp01((value - previous[0]) / (limit - previous[0])));
    }
  }
  return LAST_HEIGHT_COLOR;
}

/** 起点五条车道由左到右依次：白、黄、红、蓝、绿 */
const START_COLORS = ["#F7F6F2", "#E9D965", "#E97075", "#60A7DE", "#69B890"];
/** 高度色板名到目标色的映射，替代多段三元比较。 */
const HEIGHT_PALETTE_TARGETS: Record<string, string> = {
  "light-green": "#9FDDB8",
  blue: "#65A5EF",
  yellow: "#E4D85B",
  orange: "#EEA154",
  purple: "#CBB3ED",
};

/**
 * surfaceColor 保留 projectHeightColor 注入点。
 * 注入点作为显式参数提供，调用方无需修改生成文件。
 */
export function surfaceColor(shape: SurfaceShape, z: number, t: number, project?: ProjectHeightColor | null): string {
  const safeZ = Number.isFinite(z) ? z : 0;
  const safeT = Number.isFinite(t) ? t : 0;
  // 注入的着色回调可能来自损坏的 props；非函数按未注入处理，走默认取色。
  if (typeof project === "function") return project(safeZ, shape, safeZ, safeT);
  // 形状容器可能来自损坏的场景数据；WeakMap 只接受对象，非对象先归一到共享空形状。
  if (!shape || typeof shape !== "object") shape = EMPTY_SHAPE;
  if (shape.heightColor === false && shape.color) return shape.color;

  let bucket = surfaceColorCache.get(shape);
  const key = `${safeZ}\u0000${safeT}`;
  let cached: string | undefined;
  if (bucket) {
    cached = bucket.get(key);
    if (cached !== undefined) return cached;
  } else {
    bucket = new Map();
    surfaceColorCache.set(shape, bucket);
  }

  if (shape.key === "start") {
    const position = (START_COLORS.length - 1) * clamp01(safeT);
    const index = Math.min(START_COLORS.length - 2, Math.floor(position));
    cached = mix(START_COLORS[index]!, START_COLORS[index + 1]!, position - index);
  } else if (shape.kind === "cliff") {
    cached = "#E65459";
  } else {
    const peak = shape.peak ?? 0;
    const ratio = Number.isFinite(peak) && peak > 0 ? clamp01(safeZ / peak) : 0;
    const palette = shape.heightPalette;
    if (palette) {
      // 色板名来自赛道数据（可能是导入的 JSON）；直接索引普通对象会让
      // __proto__/constructor 取到 Object.prototype，后续 rgbOf 对它 slice 抛错。
      const target = Object.prototype.hasOwnProperty.call(HEIGHT_PALETTE_TARGETS, palette)
        ? HEIGHT_PALETTE_TARGETS[palette]!
        : null;
      if (target) cached = mix("#F6F5F0", target, ratio);
    }
    if (cached === undefined) cached = peak > 0 ? mix("#F6F5F0", paletteColor(peak), ratio) : "#E8E5DF";
  }

  if (bucket.size >= SURFACE_COLOR_KEY_LIMIT) {
    bucket.delete(bucket.keys().next().value!);
  }
  bucket.set(key, cached);
  return cached;
}

const SURFACE_COLOR_KEY_LIMIT = 512;
const EMPTY_SHAPE: SurfaceShape = {};
const surfaceColorCache = new WeakMap<SurfaceShape, Map<string, string>>();
