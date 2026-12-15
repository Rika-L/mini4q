import { describe, expect, it } from "vitest";
import { difficultyLabelText } from "./visual-layout";

describe("difficultyLabelText", () => {
  it("多起点里损坏的端口不中断 A/B 标注判定", () => {
    const module = { id: "ab", catalogId: "local-ab", inlet: { x: 0, y: 0 }, outlet: { x: 1, y: 0 } };
    const layout = {
      modules: [
        { id: "start", catalogId: "start", inlet: null, outlet: null },
        { id: "start2", catalogId: "start-120", inlet: { x: 0, y: 0 }, outlet: { x: 1, y: 0 } },
        module,
      ],
      connections: [
        { connected: true, from: "start", to: "ab" },
        { connected: true, from: "start2", to: "ab" },
      ],
    };
    expect(() => difficultyLabelText(layout, module)).not.toThrow();
  });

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
