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
  return value === 30 || value === 45 || value === 60 ? `slope-${value}` : null;
}

const idFlagCache = new Map<string, [boolean, boolean, boolean]>();
function idFlags(id: string): [boolean, boolean, boolean] {
  const cached = idFlagCache.get(id);
  if (cached) return cached;
  const text = String(id || "");
  const flags: [boolean, boolean, boolean] = [
    id === "jcjc-bank-approach" || id === "ramp-half" || /^(?:slope)-(30|45|60)$/.test(text),
    /^bank-(?:straight|curve)-(20|30|45|60)$/.test(text),
    /^bank-curve-(20|30|45|60)$/.test(text),
  ];
  idFlagCache.set(id, flags);
  return flags;
}

export function isAngleSlopeCatalogId(id: string): boolean {
  return idFlags(id)[0];
}

export function isAngleBankCatalogId(id: string): boolean {
  return idFlags(id)[1];
}

export function isAngleCurveCatalogId(id: string): boolean {
  return idFlags(id)[2];
}
