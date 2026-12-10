/**
 * TypeScript 忠实移植：昆仑 track-database-colors.js。
 * 保持原版的取色分支、色表与插值顺序，行为差异由对比测试约束。
 */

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

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** 十六进制颜色的 RGB 三元组缓存：色板是有限常量集，避免每次插值重复 parseInt */
const rgbCache = new Map<string, [number, number, number]>();
function rgbOf(hex: string): [number, number, number] {
  let cached = rgbCache.get(hex);
  if (!cached) {
    cached = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    rgbCache.set(hex, cached);
  }
  return cached;
}

const toHex = (value: number) => Math.round(value).toString(16).padStart(2, "0");

/** 昆仑原版颜色插值：按 16 进制通道线性插值。缓存解析结果后输出与逐通道 parseInt 版本逐字符一致 */
export function mix(from: string, to: string, ratio: number): string {
  const a = rgbOf(from);
  const b = rgbOf(to);
  return `#${toHex(a[0] * (1 - ratio) + b[0] * ratio)}${toHex(a[1] * (1 - ratio) + b[1] * ratio)}${toHex(a[2] * (1 - ratio) + b[2] * ratio)}`;
}

function paletteColor(value: number): string {
  for (let index = 1; index < HEIGHT_TABLE.length; index++) {
    const [limit, color] = HEIGHT_TABLE[index]!;
    if (value <= limit) {
      const [previousLimit, previousColor] = HEIGHT_TABLE[index - 1]!;
      return mix(previousColor, color, clamp01((value - previousLimit) / (limit - previousLimit)));
    }
  }
  return HEIGHT_TABLE.at(-1)![1];
}

/** 起点五条车道由左到右依次：白、黄、红、蓝、绿 */
const START_COLORS = ["#F7F6F2", "#E9D965", "#E97075", "#60A7DE", "#69B890"];

/**
 * 昆仑原版 surfaceColor，额外保留本项目的 projectHeightColor 注入点。
 * 注入点在原版中是补丁，这里作为显式参数存在，调用方不必再改生成文件。
 */
export function surfaceColor(shape: SurfaceShape, z: number, t: number, project?: ProjectHeightColor | null): string {
  if (project) return project(z, shape, z, t);
  if (shape.heightColor === false && shape.color) return shape.color;

  if (shape.key === "start") {
    const position = (START_COLORS.length - 1) * clamp01(t);
    const index = Math.min(START_COLORS.length - 2, Math.floor(position));
    return mix(START_COLORS[index]!, START_COLORS[index + 1]!, position - index);
  }

  if (shape.kind === "cliff") return "#E65459";

  const ratio = (shape.peak ?? 0) > 0 ? clamp01(z / shape.peak!) : 0;
  const palette = shape.heightPalette;
  if (palette) {
    const target =
      palette === "light-green"
        ? "#9FDDB8"
        : palette === "blue"
          ? "#65A5EF"
          : palette === "yellow"
            ? "#E4D85B"
            : palette === "orange"
              ? "#EEA154"
              : palette === "purple"
                ? "#CBB3ED"
                : null;
    if (target) return mix("#F6F5F0", target, ratio);
  }

  return (shape.peak ?? 0) > 0 ? mix("#F6F5F0", paletteColor(shape.peak!), ratio) : "#E8E5DF";
}
