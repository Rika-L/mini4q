import { describe, expect, it } from "vitest";
import { sortFaces } from "./isometric";

const points = [[0, 0, 0], [1, 0, 0], [1, 0, 1]] as [number, number, number][];

function hostileFace(property: string): Record<string, unknown> {
  return new Proxy({ type: "road", points }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return (target as Record<string, unknown>)[key as string];
    },
  });
}

describe("S1248 sort faces malformed getters", () => {
  it.each(["points", "type"])("tolerates a throwing %s getter", (property) => {
    const faces = [hostileFace(property), { type: "road", points }];
    let order: number[] | undefined;
    expect(() => { order = sortFaces(faces as never); }).not.toThrow();
    expect(order).toHaveLength(2);
  });

  it("keeps ordinary depth ordering", () => {
    const order = sortFaces([
      { type: "road", points: [[0, 1, 0], [1, 1, 0], [1, 1, 1]] } as never,
      { type: "road", points: [[0, 0, 0], [1, 0, 0], [1, 0, 1]] } as never,
    ]);
    expect(order).toEqual([1, 0]);
  });
});
