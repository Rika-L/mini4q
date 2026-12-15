import { appendReversed } from "./polygon-path";

/** A point on a lane boundary, in scene units. */
export interface CrossoverPoint {
  x: number;
  y: number;
}

/** A filled crossover surface: two boundary curves plus their closed outline. */
export interface CrossoverSurface {
  boundaries: CrossoverPoint[][];
  outline: CrossoverPoint[];
}

const SAMPLE_COUNT = 41;

/** 宽度/间距来自损坏的目录数据时回退默认值，避免生成 NaN 几何。 */
const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? value : fallback;

/** Ease a lane from one vertical offset to another across the full width. */
function laneCurve(startY: number, endY: number, width: number): CrossoverPoint[] {
  const deltaY = endY - startY;
  const points = new Array<CrossoverPoint>(SAMPLE_COUNT);
  for (let index = 0; index < SAMPLE_COUNT; index++) {
    const progress = index / (SAMPLE_COUNT - 1);
    points[index] = {
      x: width * progress,
      y: startY + deltaY * (progress * progress * (3 - 2 * progress)),
    };
  }
  return points;
}

/** The S-shaped lane paths of a 3- or 5-lane crossover. Other counts have none. */
export function crossoverLanePaths(laneCount: number, width = 160, spacing = 14): CrossoverPoint[][] {
  if (laneCount !== 3 && laneCount !== 5) return [];
  const safeWidth = finiteOr(width, 160);
  const safeSpacing = finiteOr(spacing, 14);
  const paths = new Array<CrossoverPoint[]>(laneCount);
  for (let index = 0; index < laneCount; index++) {
    const start = (index - (laneCount - 1) / 2) * safeSpacing;
    const end = index === laneCount - 1 ? -((laneCount - 1) / 2) * safeSpacing : start + safeSpacing;
    paths[index] = laneCurve(start, end, safeWidth);
  }
  return paths;
}

/** Filled ribbon surfaces that sit between the crossover's lane boundaries. */
const surfacesCache = new Map<string, CrossoverSurface[]>();
export function crossoverSurfaces(laneCount: number, width = 160, spacing = 14): CrossoverSurface[] {
  const safeWidth = finiteOr(width, 160);
  const safeSpacing = finiteOr(spacing, 14);
  const key = `${laneCount}:${safeWidth}:${safeSpacing}`;
  const cached = surfacesCache.get(key);
  if (cached) return cached;
  const paths = crossoverLanePaths(laneCount, safeWidth, safeSpacing);
  if (paths.length === 0) {
    surfacesCache.set(key, []);
    return [];
  }

  const parallel = new Array<CrossoverPoint[]>(laneCount);
  for (let index = 0; index < laneCount; index++) {
    const offset = (-laneCount * safeSpacing) / 2 + index * safeSpacing;
    parallel[index] = laneCurve(offset, offset + safeSpacing, safeWidth);
  }
  const lastPath = paths[paths.length - 1]!;
  const ends = new Array<CrossoverPoint[]>(2);
  for (let side = 0; side < 2; side++) {
    const offset = side === 0 ? -safeSpacing / 2 : safeSpacing / 2;
    const mapped = new Array<CrossoverPoint>(lastPath.length);
    for (let index = 0; index < lastPath.length; index++) {
      const point = lastPath[index]!;
      mapped[index] = { x: point.x, y: point.y + offset };
    }
    ends[side] = mapped;
  }

  const result: CrossoverSurface[] = [
    { boundaries: parallel, outline: appendReversed(parallel[0]!, parallel[parallel.length - 1]!) },
    { boundaries: ends, outline: appendReversed(ends[0]!, ends[ends.length - 1]!) },
  ];
  surfacesCache.set(key, result);
  return result;
}

const crossoverVisual = { crossoverLanePaths, crossoverSurfaces };

export default crossoverVisual;
