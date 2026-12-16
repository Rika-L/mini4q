import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

describe("S1163 track label cache", () => {
  it("reuses the bounded helper for track-scene label textures", () => {
    const source = readFileSync(fileURLToPath(new URL("./track-scene.tsx", import.meta.url)), "utf8");
    expect(source).toContain("cachedByText(labelTextureCache");
  });
});
