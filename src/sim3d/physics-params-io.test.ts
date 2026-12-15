import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { clampPhysicsParam, isParamsModified, modifiedParamKeys, parsePhysicsParams } from "./physics-params-io";

describe("clampPhysicsParam", () => {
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
});

describe("modifiedParamKeys", () => {
  it("默认参数返回空列表", () => {
    expect(modifiedParamKeys(DEFAULT_PHYSICS_PARAMS)).toEqual([]);
  });

  it("列出所有偏离默认值的键", () => {
    expect(modifiedParamKeys({ ...DEFAULT_PHYSICS_PARAMS, maxSpeed: 5, engineForce: 3 }))
      .toEqual(["engineForce", "maxSpeed"]);
  });
});
