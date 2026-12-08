import { describe, expect, it } from "vitest";
import { HEIGHT_BANDS, heightBandIndex, heightColor } from "./height-color";

describe("高度着色", () => {
  it("地面与每上升一个坡道的高差各占一档", () => {
    expect(heightBandIndex(0)).toBe(0);
    expect(heightBandIndex(75)).toBe(1);
    expect(heightBandIndex(76)).toBe(2);
    expect(heightBandIndex(150)).toBe(2);
    expect(heightBandIndex(151)).toBe(3);
    expect(heightBandIndex(600)).toBe(4);
    expect(heightBandIndex(601)).toBe(5);
  });

  it("坡头前后的直道颜色不同", () => {
    expect(heightColor(0)).not.toBe(heightColor(75));
    expect(heightColor(75)).toBe(heightColor(60));
  });

  it("低于地面的高度按地面处理", () => {
    expect(heightBandIndex(-20)).toBe(0);
  });

  it("每档都有自己的颜色，图例与档位一一对应", () => {
    expect(new Set(HEIGHT_BANDS.map((band) => band.color)).size).toBe(HEIGHT_BANDS.length);
  });
});
