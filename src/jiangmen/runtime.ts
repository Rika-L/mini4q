/**
 * TypeScript 忠实移植：昆仑 track-database-runtime.js 中场景构建用到的分类判断。
 */
const ANGLE_REGEX = /(?:slope|bank-(?:straight|curve))-(20|30|45|60)$/;

export function angleFamilyFromCatalogId(id: string): number | null {
  if (id === "jcjc-bank-approach" || id === "ramp-half") return 20;
  return Number(String(id || "").match(ANGLE_REGEX)?.[1]) || null;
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
