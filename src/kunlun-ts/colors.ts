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

/** 昆仑原版颜色插值：按 16 进制通道线性插值 */
export function mix(from: string, to: string, ratio: number): string {
  return `#${[1, 3, 5]
    .map((offset) => {
      const a = parseInt(from.slice(offset, offset + 2), 16);
      const b = parseInt(to.slice(offset, offset + 2), 16);
      return Math.round(a * (1 - ratio) + b * ratio).toString(16).padStart(2, "0");
    })
    .join("")}`;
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

const START_COLORS = ["#E97075", "#F1AB59", "#E9D965", "#69B890", "#60A7DE", "#8D7AC3"];

/**
 * 昆仑原版 surfaceColor，额外保留本项目的 projectHeightColor 注入点。
 * 注入点在原版中是补丁，这里作为显式参数存在，调用方不必再改生成文件。
 */
export function surfaceColor(shape: SurfaceShape, z: number, t: number, project?: ProjectHeightColor | null): string {
  if (project) return project(z, shape, z, t);
  if (shape.heightColor === false && shape.color) return shape.color;

  if (shape.key === "start") {
    const position = 5 * clamp01(t);
    const index = Math.min(4, Math.floor(position));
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
