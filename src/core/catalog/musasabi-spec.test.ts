import { describe, expect, it } from "vitest";
import { getPieceDef } from "./index";
import { MUSASABI, MUSASABI_T, MUSASABI_EDGES, MUSASABI_LAUNCH_PX, musasabiElevationSamples } from "./musasabi-spec";

describe("飞鼠换道器：官方俯视逐像素几何、长度360、坡高100", () => {
  it("长度360、坡高100、断口区间来自官方扫描", () => {
    expect(MUSASABI.lengthMm).toBe(3600);
    expect(MUSASABI.peakMm).toBe(100);
    expect(MUSASABI.landStartPx).toBe(550);
    expect(MUSASABI.landEndPx).toBe(860);
    expect(MUSASABI_LAUNCH_PX.start).toBe(140);
    expect(MUSASABI_LAUNCH_PX.end).toBe(425);
    expect(MUSASABI_T.launchEnd).toBeCloseTo(425 / 1014, 12);
    expect(MUSASABI_T.landStart).toBeCloseTo(550 / 1014, 12);
  });
  it("起跳楔形与落地平行四边形都保持官方顶点", () => {
    expect(MUSASABI_EDGES.launchTop).toEqual([[140, 423], [200, 410], [300, 379], [400, 350], [425, 391]]);
    expect(MUSASABI_EDGES.launchBottom).toEqual([[140, 452], [220, 451], [300, 438], [400, 415], [425, 413]]);
    expect(MUSASABI_EDGES.landTop[0]).toEqual([550, 323]);
    expect(MUSASABI_EDGES.landBottom.at(-1)).toEqual([860, 320]);
  });
  it("高度剖面双端起伏且与目录一致", () => {
    const samples = musasabiElevationSamples((v)=>Math.round(v*100)/100);
    const def = getPieceDef("musasabi-changer")!;
    expect(def.height.kind==="profile"?def.height.samples:[]).toEqual(samples);
    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBe(0);
    expect(Math.max(...samples)).toBeCloseTo(MUSASABI.peakMm,6);
  });
});
