import { describe, expect, it } from "vitest";
import { difficultyLabelText } from "./visual-layout";

describe("difficultyLabelText", () => {
  it("损坏的模块与连接容器被忽略而不抛错", () => {
    const module = { id: "a", catalogId: "local-ab", inlet: { x: 0, y: 0 }, outlet: { x: 1, y: 0 } };
    for (const modules of [null, undefined, 42, "bad"]) {
      expect(() => difficultyLabelText({ modules, connections: null }, module)).not.toThrow();
    }
    const layout = {
      modules: [module, null, 42],
      connections: [null, 42, {}, { connected: true, from: "a", to: "a" }],
    };
    expect(() => difficultyLabelText(layout, module)).not.toThrow();
  });
});
