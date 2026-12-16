import { describe, expect, it } from "vitest";
import { cachedByText } from "./visual-scene";

describe("S1181 bounded text cache", () => {
  it("ignores a malformed cache container and still returns a created value", () => {
    for (const cache of [null, undefined, 42, {}, "cache"]) {
      let created = 0;
      expect(cachedByText(cache as never, "text", () => ++created, 2)).toBe(1);
      expect(cachedByText(cache as never, "text", () => ++created, 2)).toBe(2);
      expect(created).toBe(2);
    }
  });
});
