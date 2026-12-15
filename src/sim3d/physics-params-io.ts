import { DEFAULT_PHYSICS_PARAMS, PHYSICS_PARAM_LIMITS, type PhysicsParams } from "./freebody-types";

/** 把单个物理参数钳制到安全范围；非有限值返回 null（不更新）。 */
export function clampPhysicsParam(key: keyof PhysicsParams, value: number): number | null {
  // 运行时可能来自 JSON/as 强转的非法键；缺范围时直接跳过，避免解构 undefined 抛错。
  if (!Object.prototype.hasOwnProperty.call(PHYSICS_PARAM_LIMITS, key)) return null;
  if (!Number.isFinite(value)) return null;
  const [min, max] = PHYSICS_PARAM_LIMITS[key];
  return Math.max(min, Math.min(max, value));
}

/**
 * 把剪贴板里的调参 JSON 解析成安全的补丁。
 * 只接受已知键、有限数字，并钳制到安全范围；未知键与非法值直接忽略，
 * 这样即使粘贴了别的内容也不会破坏模拟器状态。
 */
export function parsePhysicsParams(text: string): Partial<PhysicsParams> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const patch: Partial<PhysicsParams> = {};
  let count = 0;
  for (const key of Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof PhysicsParams>) {
    const value = source[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const safe = clampPhysicsParam(key, value);
    if (safe === null) continue;
    patch[key] = safe;
    count++;
  }
  return count > 0 ? patch : {};
}

/** 调参是否与默认值不同（逐项比较，供 UI 标记「已调校」）。 */
export function isParamsModified(params: PhysicsParams): boolean {
  if (!params || typeof params !== "object" || Array.isArray(params)) return false;
  for (const key of Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof PhysicsParams>) {
    if (params[key] !== DEFAULT_PHYSICS_PARAMS[key]) return true;
  }
  return false;
}

/** 返回所有偏离默认值的参数键，供 UI 高亮具体调过的滑块。 */
export function modifiedParamKeys(params: PhysicsParams): Array<keyof PhysicsParams> {
  const keys: Array<keyof PhysicsParams> = [];
  if (!params || typeof params !== "object" || Array.isArray(params)) return keys;
  for (const key of Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof PhysicsParams>) {
    if (params[key] !== DEFAULT_PHYSICS_PARAMS[key]) keys.push(key);
  }
  return keys;
}
