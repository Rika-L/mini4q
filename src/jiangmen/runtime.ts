/**
 * 场景构建用到的轨道分类判断。
 */
const ANGLE_REGEX = /(?:slope|bank-(?:straight|curve))-(20|30|45|60)$/;

/** catalogId 可能来自导入/调试数据；非字符串按普通零件处理，不进入正则匹配。 */
const safeId = (id: unknown): string => (typeof id === "string" ? id : "");

const angleFamilyCache = new Map<string, number | null>();
export function angleFamilyFromCatalogId(id: string): number | null {
  const key = safeId(id);
  const cached = angleFamilyCache.get(key);
  if (cached !== undefined) return cached;
  const family = key === "jcjc-bank-approach" || key === "ramp-half"
    ? 20
    : Number(key.match(ANGLE_REGEX)?.[1]) || null;
  angleFamilyCache.set(key, family);
  return family;
}

export function angleSlopeCatalogId(angle: number | string, laneCount = 3): string | null {
  const value = Number(angle);
  if (value === 20) return Number(laneCount) === 5 ? "ramp-half" : "jcjc-bank-approach";
  return value === 30 || value === 45 || value === 60 ? `slope-${value}` : null;
}

const idFlagCache = new Map<string, [boolean, boolean, boolean]>();
function idFlags(id: string): [boolean, boolean, boolean] {
  const key = safeId(id);
  const cached = idFlagCache.get(key);
  if (cached) return cached;
  const flags: [boolean, boolean, boolean] = [
    key === "jcjc-bank-approach" || key === "ramp-half" || /^(?:slope)-(20|30|45|60)$/.test(key),
    /^bank-(?:straight|curve)-(20|30|45|60)$/.test(key),
    /^bank-curve-(20|30|45|60)$/.test(key),
  ];
  idFlagCache.set(key, flags);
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
