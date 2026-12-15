import { describe, expect, it } from "vitest";
import { catalog } from "./catalog";
import { MUSASABI, MUSASABI_LAUNCH_PX } from "../core/catalog/musasabi-spec";
describe("飞鼠换道器官方逐像素几何", () => {
  it("落地官方平行四边形 + 起跳官方短楔形、坡唇正对、中间错位断口、360cm双端起伏", () => {
    const def = catalog["musasabi-changer"]!;
    const launch = def.databaseShape.lanes[5]!, landing = def.databaseShape.lanes[6]!;
    const span = def.lengthMm!*0.12;
    const tOf = (p:{x:number})=>p.x/span;
    expect(def.lengthMm).toBe(3600);
    expect(tOf(launch.left[0]!)).toBeCloseTo(MUSASABI_LAUNCH_PX.start/1014,3);
    expect(tOf(launch.left.at(-1)!)).toBeCloseTo(MUSASABI_LAUNCH_PX.end/1014,3);
    expect(tOf(landing.left[0]!)).toBeCloseTo(550/1014,3);
    expect(tOf(landing.left.at(-1)!)).toBeCloseTo(860/1014,3);
    expect(launch.left.at(-1)!.z!).toBeGreaterThan(10);
    expect(landing.left[0]!.z!).toBeGreaterThan(10);
    expect(landing.left.at(-1)!.z!).toBeLessThan(2);
    const lipL=(launch.left.at(-1)!.y!+launch.right.at(-1)!.y!)/2;
    const lipR=(landing.left[0]!.y!+landing.right[0]!.y!)/2;
    // B2 定版：起跳段贴官方左半短楔形、落地段贴官方右半平行四边形。
    // 坡唇近似正对：spec 像素落点 402+345=747（赛道像素中线 374.5，理想和 749）。
    const lipSumSpecPx = lipL + lipR + 749;
    expect(lipSumSpecPx).toBeGreaterThan(744);
    expect(lipSumSpecPx).toBeLessThan(752);
    expect(lipL).toBeGreaterThan(0);
    expect(lipR).toBeLessThan(0);
    expect(Math.abs(Math.abs(lipL) - Math.abs(lipR))).toBeLessThan(4);
  });

});
