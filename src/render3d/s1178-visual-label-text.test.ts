import { describe, expect, it } from "vitest";
import { visualLabelText } from "./visual-scene";

describe("S1178 visual label text", () => {
  it("falls back for non-string labels that cannot be stringified", () => {
    const hostile = { toString() { throw new Error("bad label"); } };
    expect(visualLabelText({ text: hostile } as never)).toBe("标注");
    expect(visualLabelText({ text: Symbol("label") } as never)).toBe("标注");
  });
});
