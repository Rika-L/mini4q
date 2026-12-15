import { HEIGHT_SCALE_MAX } from "@/render2d/height-color";

export type TickAlignment = "start" | "center" | "end";

export interface TickPosition {
  bottom: number;
  alignment: TickAlignment;
  transform: string;
}

export function tickPosition(z: number, scaleMax = HEIGHT_SCALE_MAX): TickPosition {
  const height = Number.isFinite(z) && Number.isFinite(scaleMax) && scaleMax > 0 ? z / scaleMax : 0;
  if (height <= 0) return { bottom: 0, alignment: "start", transform: "none" };
  if (height >= 1) return { bottom: 100, alignment: "end", transform: "translateY(-100%)" };
  return { bottom: height * 100, alignment: "center", transform: "translateY(-50%)" };
}
