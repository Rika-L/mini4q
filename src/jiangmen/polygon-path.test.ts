import { describe, expect, it } from "vitest";
import { appendReversed } from "./polygon-path";

describe("appendReversed", () => {
  it("keeps first in order and appends second in reverse", () => {
    expect(appendReversed([1, 2], [3, 4, 5])).toEqual([1, 2, 5, 4, 3]);
  });

  it("handles empty segments and does not mutate its inputs", () => {
    const first = ["a"];
    const second = ["b", "c"];
    expect(appendReversed(first, second)).toEqual(["a", "c", "b"]);
    expect(appendReversed([], second)).toEqual(["c", "b"]);
    expect(appendReversed(first, [])).toEqual(["a"]);
    expect(appendReversed([], [])).toEqual([]);
    expect(first).toEqual(["a"]);
    expect(second).toEqual(["b", "c"]);
  });
});
