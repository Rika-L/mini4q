import { describe, expect, it } from "vitest";
import crossoverVisual from "./crossover-visual";

const { crossoverLanePaths, crossoverSurfaces } = crossoverVisual;

describe("crossover visual behavior lock", () => {
  it("lane paths for supported counts", () => {
    for (const count of [3, 5, 2, 4]) {
      const paths = crossoverLanePaths(count, 160, 14);
      const surfaces = crossoverSurfaces(count, 160, 14);
      expect({ count, paths, surfaces }).toMatchSnapshot();
    }
  });
});