/**
 * 飞鼠换道器（Musasabi Changer）的唯一权威几何参数。
 *
 * 几何以田宫 2020 官方俯视图逐像素扫描为准：
 * - 左半起跳段是官方短楔形（从赛道下缘连续长出、尖端在左、断口端垂直切断）；
 * - 右半落地段是官方平行四边形；
 * - 两段坡唇正对（和≈749）、错位断开，赛车从起跳段末端腾空飞越换道；
 * - 高度剖面双端起伏，坡道低矮且不使用可见支撑。
 */

export const MUSASABI = {
  /** 全长 3 个标准直道块 = 3600 mm */
  lengthMm: 3600,
  /** 坡顶相对地面的抬升（约 2 个护墙高） */
  peakMm: 100,
  /** 赛道总宽 */
  roadWidthMm: 590,
  /** 俯视图坐标系像素宽（3600mm 对应 span） */
  imageSpan: 1014,
  imageTop: 292,
  imageBottom: 457,
  /** 起跳段像素区间（官方扫描） */
  launchStartPx: 140,
  launchEndPx: 425,
  /** 落地段像素区间（官方扫描） */
  landStartPx: 550,
  landEndPx: 860,
} as const;

/** 起跳段像素区间 */
export const MUSASABI_LAUNCH_PX = {
  start: MUSASABI.launchStartPx,
  end: MUSASABI.launchEndPx,
} as const;

export const MUSASABI_T = {
  launchStart: MUSASABI_LAUNCH_PX.start / MUSASABI.imageSpan,
  launchEnd: MUSASABI_LAUNCH_PX.end / MUSASABI.imageSpan,
  landStart: MUSASABI.landStartPx / MUSASABI.imageSpan,
  landEnd: MUSASABI.landEndPx / MUSASABI.imageSpan,
} as const;

/** 两条坡道的上下边：直接来自官方 2020 俯视图逐像素扫描。 */
export const MUSASABI_EDGES = {
  launchTop: [[140, 423], [200, 410], [300, 379], [400, 350], [425, 391]] as const,
  launchBottom: [[140, 452], [220, 451], [300, 438], [400, 415], [425, 413]] as const,
  landTop: [[550, 323], [700, 298], [725, 296], [745, 337], [820, 323], [860, 320]] as const,
  landBottom: [[550, 367], [575, 371], [700, 347], [725, 341], [745, 337], [820, 323], [860, 320]] as const,
} as const;

/** 落地段边线别名（兼容旧名称） */
export const LAND_EDGES = {
  top: MUSASABI_EDGES.landTop,
  bottom: MUSASABI_EDGES.landBottom,
};

/** 97 点高度剖面：起跳抬升 → 断口高位 → 落地回落（双端起伏）。 */
export function musasabiElevationSamples(round?: (value: number) => number): number[] {
  const { launchStart, launchEnd, landStart, landEnd } = MUSASABI_T;
  const linear = (value: number) => Math.min(1, Math.max(0, value));
  const peak = MUSASABI.peakMm;
  const finish = (value: number) => (round ? round(value) : value);
  return Array.from({ length: 97 }, (_, index) => {
    const t = index / 96;
    if (t < launchStart || t > landEnd) return 0;
    if (t <= launchEnd) return finish(peak * linear((t - launchStart) / (launchEnd - launchStart)));
    if (t < landStart) return peak;
    return finish(peak * (1 - linear((t - landStart) / (landEnd - landStart))));
  });
}
