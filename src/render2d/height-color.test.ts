import { describe, expect, it } from "vitest";
import { HEIGHT_BANDS, heightBandIndex, heightBandLabel, heightColor } from "./height-color";

describe("高度着色", () => {
  it("地面与每上升一个坡道的高差各有参考档位", () => {
    expect(heightBandIndex(0)).toBe(0);
    expect(heightBandIndex(75)).toBe(1);
    expect(heightBandIndex(76)).toBe(2);
    expect(heightBandIndex(150)).toBe(2);
    expect(heightBandIndex(151)).toBe(3);
    expect(heightBandIndex(600)).toBe(4);
    expect(heightBandIndex(601)).toBe(5);
  });

  it("不足一个高差的高度也有自己的颜色", () => {
    expect(heightColor(0)).not.toBe(heightColor(20));
    expect(heightColor(20)).not.toBe(heightColor(40));
    expect(heightColor(40)).not.toBe(heightColor(60));
    expect(heightColor(60)).not.toBe(heightColor(75));
  });

  it("叠三层坡的高度各不相同", () => {
    expect(heightColor(75)).not.toBe(heightColor(150));
    expect(heightColor(150)).not.toBe(heightColor(225));
    expect(heightColor(225)).not.toBe(heightColor(300));
  });

  it("超过一个高差但没到下一个档位时颜色也随高度变化", () => {
    expect(heightColor(90)).not.toBe(heightColor(75));
    expect(heightColor(90)).not.toBe(heightColor(120));
    expect(heightColor(120)).not.toBe(heightColor(150));
  });

  it("低于地面的高度按地面处理", () => {
    expect(heightBandIndex(-20)).toBe(0);
    expect(heightColor(-20)).toBe(heightColor(0));
  });

  it("非有限高度按地面处理，不产生黑色或封顶色", () => {
    for (const z of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(heightBandIndex(z)).toBe(0);
      expect(heightColor(z)).toBe(heightColor(0));
    }
  });

  it("每档都有自己的颜色，图例与档位一一对应", () => {
    expect(new Set(HEIGHT_BANDS.map((band) => band.color)).size).toBe(HEIGHT_BANDS.length);
  });

  it("图例文字给出高度所在的参考档位", () => {
    expect(heightBandLabel(0)).toContain("地面");
    // 标签用高度区间描述，不再用旧 75mm 规范的「几层」说法
    expect(heightBandLabel(75)).toContain("75");
    expect(heightBandLabel(150)).toContain("150");
    expect(heightBandLabel(160.77)).toContain("150～300");
  });
});
