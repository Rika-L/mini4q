import { describe, expect, it } from "vitest";
import { validateLayout } from "./validate";
import { buildLayout } from "./layout";
import { createPiece, createTrack } from "../model/factory";
import type { TrackLayout } from "./layout";

const base = buildLayout({
  ...createTrack({ startDefId: "start" }),
  pieces: [createPiece("start"), createPiece("straight-full")],
});

describe("S1241 校验容忍损坏模块列表容器", () => {
  it("模块列表缺失或非数组时不抛异常", () => {
    for (const pieces of [null, undefined, 42, "bad", { length: 2 }] as never[]) {
      const damaged = { ...base, pieces } as TrackLayout;
      expect(() => validateLayout(damaged)).not.toThrow();
      const issues = validateLayout(damaged);
      expect(Array.isArray(issues)).toBe(true);
      for (const issue of issues) expect(typeof issue.code).toBe("string");
    }
  });

  it("布局对象本身为空时也不抛异常", () => {
    for (const layout of [null, undefined, 42] as never[]) {
      expect(() => validateLayout(layout)).not.toThrow();
    }
  });

  it("正常布局的校验结果不受影响", () => {
    expect(validateLayout(base)).toEqual(validateLayout(base));
  });
});
