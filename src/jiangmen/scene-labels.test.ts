import { describe, expect, it } from "vitest";
import { difficultyLabelModules } from "./scene";

describe("difficultyLabelModules", () => {
  it("损坏的模块与连接容器按空处理而不抛错", () => {
    for (const modules of [null, undefined, 42, {}, "bad"]) {
      expect(() => difficultyLabelModules({ modules, connections: null })).not.toThrow();
      expect(difficultyLabelModules({ modules, connections: null })).toEqual([]);
    }
  });

  it("损坏的连接项被忽略", () => {
    const layout = {
      modules: [{ id: "m1", catalogId: "bank-curve-30" }],
      connections: [null, 42, {}, { connected: true }],
    };
    expect(() => difficultyLabelModules(layout)).not.toThrow();
    expect(Array.isArray(difficultyLabelModules(layout))).toBe(true);
  });
});
