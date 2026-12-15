import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS, PHYSICS_PARAM_LIMITS, PHYSICS_PARAM_UI_RANGES } from "./freebody-types";
import { clampPhysicsParam, isParamsModified, modifiedParamKeys, parsePhysicsParams } from "./physics-params-io";

describe("clampPhysicsParam", () => {
  it("默认值与 UI 范围都落在安全限值内", () => {
    for (const key of Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof typeof DEFAULT_PHYSICS_PARAMS>) {
      const [min, max] = PHYSICS_PARAM_LIMITS[key];
      expect(min, key).toBeLessThan(max);
      const value = DEFAULT_PHYSICS_PARAMS[key];
      expect(value, key).toBeGreaterThanOrEqual(min);
      expect(value, key).toBeLessThanOrEqual(max);
      const ui = PHYSICS_PARAM_UI_RANGES[key];
      if (!ui) continue;
      expect(ui[0], key).toBeGreaterThanOrEqual(min);
      expect(ui[1], key).toBeLessThanOrEqual(max);
      expect(ui[0], key).toBeLessThanOrEqual(ui[1]);
    }
  });

  it("非有限值返回 null，供调用方跳过更新", () => {
    expect(clampPhysicsParam("maxSpeed", Number.NaN)).toBeNull();
    expect(clampPhysicsParam("engineForce", Number.POSITIVE_INFINITY)).toBeNull();
    expect(clampPhysicsParam("unknown" as never, 1)).toBeNull();
  });

  it("钳制到该参数的安全范围", () => {
    expect(clampPhysicsParam("maxSpeed", 999)).toBe(50);
    expect(clampPhysicsParam("maxSpeed", -5)).toBe(0.1);
    expect(clampPhysicsParam("lateralGripMu", 3)).toBe(3);
  });
});

describe("parsePhysicsParams", () => {
  it("解析有效参数并忽略未知键", () => {
    const text = JSON.stringify({ ...DEFAULT_PHYSICS_PARAMS, bogus: 99 });
    const patch = parsePhysicsParams(text);
    expect(patch).toEqual(DEFAULT_PHYSICS_PARAMS);
    expect("bogus" in patch).toBe(false);
  });

  it("非法 JSON 与非对象返回空补丁", () => {
    expect(parsePhysicsParams("not json")).toEqual({});
    expect(parsePhysicsParams("[]")).toEqual({});
    expect(parsePhysicsParams("null")).toEqual({});
  });

  it("忽略非法值并钳制越界值", () => {
    const patch = parsePhysicsParams(JSON.stringify({ maxSpeed: 999, wheelGrip: Number.NaN, engineForce: -5 }));
    expect(patch.maxSpeed).toBe(50);
    expect(patch.engineForce).toBe(0);
    expect(patch).not.toHaveProperty("wheelGrip");
  });

  it("没有任何有效参数时返回空补丁", () => {
    expect(parsePhysicsParams(JSON.stringify({ wheelGrip: "fast" }))).toEqual({});
  });
});

describe("isParamsModified", () => {
  it("默认参数未修改", () => {
    expect(isParamsModified(DEFAULT_PHYSICS_PARAMS)).toBe(false);
  });

  it("任一项不同即为已修改", () => {
    expect(isParamsModified({ ...DEFAULT_PHYSICS_PARAMS, maxSpeed: 2 })).toBe(true);
    expect(isParamsModified({ ...DEFAULT_PHYSICS_PARAMS, massKg: DEFAULT_PHYSICS_PARAMS.massKg + 0.01 })).toBe(true);
  });

  it("畸形 params 不抛错，按未修改处理", () => {
    for (const bad of [null, undefined, 42, [], "bad"]) {
      expect(() => isParamsModified(bad as never)).not.toThrow();
      expect(isParamsModified(bad as never)).toBe(false);
    }
  });
});

describe("modifiedParamKeys", () => {
  it("默认参数返回空列表", () => {
    expect(modifiedParamKeys(DEFAULT_PHYSICS_PARAMS)).toEqual([]);
  });

  it("列出所有偏离默认值的键", () => {
    expect(modifiedParamKeys({ ...DEFAULT_PHYSICS_PARAMS, maxSpeed: 5, engineForce: 3 }))
      .toEqual(["engineForce", "maxSpeed"]);
  });

  it("畸形 params 不抛错，返回空列表", () => {
    for (const bad of [null, undefined, 42, [], "bad"]) {
      expect(() => modifiedParamKeys(bad as never)).not.toThrow();
      expect(modifiedParamKeys(bad as never)).toEqual([]);
    }
  });
});
