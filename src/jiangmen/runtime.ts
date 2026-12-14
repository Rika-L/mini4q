/**
 * 场景构建用到的轨道分类判断。
 */
const ANGLE_REGEX = /(?:slope|bank-(?:straight|curve))-(20|30|45|60)$/;

const angleFamilyCache = new Map<string, number | null>();
export function angleFamilyFromCatalogId(id: string): number | null {
  const cached = angleFamilyCache.get(id);
  if (cached !== undefined) return cached;
  const family = id === "jcjc-bank-approach" || id === "ramp-half"
    ? 20
    : Number(String(id || "").match(ANGLE_REGEX)?.[1]) || null;
  angleFamilyCache.set(id, family);
  return family;
}

export function angleSlopeCatalogId(angle: number | string, laneCount = 3): string | null {
  const value = Number(angle);
  if (value === 20) return Number(laneCount) === 5 ? "ramp-half" : "jcjc-bank-approach";
  return [30, 45, 60].includes(value) ? `slope-${value}` : null;
}

export function isAngleSlopeCatalogId(id: string): boolean {
  return id === "jcjc-bank-approach" || id === "ramp-half" || /^(?:slope)-(30|45|60)$/.test(String(id || ""));
}

export function isAngleBankCatalogId(id: string): boolean {
  return /^bank-(?:straight|curve)-(20|30|45|60)$/.test(String(id || ""));
}

export function isAngleCurveCatalogId(id: string): boolean {
  return /^bank-curve-(20|30|45|60)$/.test(String(id || ""));
}
