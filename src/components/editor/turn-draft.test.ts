import { describe, expect, it } from "vitest";
import { parseTurnDraft } from "./turn-draft";

describe("parseTurnDraft", () => {
  it("空输入不提交，避免把转角误设成 0", () => {
    expect(parseTurnDraft("")).toBeNull();
    expect(parseTurnDraft("   ")).toBeNull();
    expect(parseTurnDraft(null)).toBeNull();
  });

  it("有效数字按数值提交，非法输入不提交", () => {
    expect(parseTurnDraft("15")).toBe(15);
    expect(parseTurnDraft("-7.5")).toBe(-7.5);
    expect(parseTurnDraft(0)).toBe(0);
    expect(parseTurnDraft("abc")).toBeNull();
    expect(parseTurnDraft(Number.NaN)).toBeNull();
  });
});
