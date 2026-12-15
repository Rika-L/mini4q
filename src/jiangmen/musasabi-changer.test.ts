import { describe, expect, it } from "vitest";
import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackLayout } from "./adapter";
import { catalog } from "./catalog";

describe("飞鼠换道器自定义零件", () => {
  it("在江门内核注册了五轨地面车道 + 官方起跳短楔形和落地平行四边形", () => {
    const def = catalog["musasabi-changer"]!;
    expect(def.label).toBe("飞鼠换道器");
    expect(def.databaseShape.lanes).toHaveLength(7);
    expect(def.lengthMm).toBe(3600);
  });

  it("起跳段抬升、落地段回落，官方两段错位、坡唇正对、中间有飞越空隙", () => {
    const def = catalog["musasabi-changer"]!;
    const launch = def.databaseShape.lanes[5]!;
    const landing = def.databaseShape.lanes[6]!;
    const launchStart = launch.left[0]!;
    const launchEnd = launch.left.at(-1)!;
    const landingEnd = landing.left.at(-1)!;

    const maxLaunchZ = Math.max(...launch.left.map((p) => p.z ?? 0));
    expect(maxLaunchZ).toBeGreaterThan(10);
    // 双端起伏：起跳坡末端抬升，落地坡末端回落到地面。
    expect(Math.abs((launchEnd.z ?? 0) - maxLaunchZ)).toBeLessThan(maxLaunchZ);
    expect(landingEnd.z ?? 0).toBeLessThan(2);
    expect(Math.max(...landing.left.map((p) => p.z ?? 0))).toBeGreaterThan(10);

    // 两段坡都沿行进方向斜跨换道：入口与出口横向位置明显不同。
    const launchStartY = launchStart.y!;
    const launchEndY = Math.min(...launch.left.map((p) => p.y!));
    expect(Math.abs(launchEndY - launchStartY)).toBeGreaterThan(10);
    // 落地段上边先升后回落、首尾接近（官方顶点 320→296→320），下边持续斜跨。
    expect(landing.right.at(-1)!.y!).toBeLessThan(landing.right[0]!.y! - 5);

    // B2 定版：起跳段贴官方左半短楔形、落地段贴官方右半平行四边形，坡唇在断口两端近似正对。
    expect(launchEndY).toBeLessThan(launchStartY);
    expect(landing.right.at(-1)!.y!).toBeLessThan(landing.right[0]!.y! - 5);
    // 官方俯视扫描：起跳段 x_img=140..425、落地段 x_img=550..860，中间错位断口完成换道。
    const span = def.lengthMm! * 0.12;
    expect(launch.left[0]!.x! / span).toBeCloseTo(140/1014, 4);
    expect(landing.left[0]!.x! / span).toBeCloseTo(550/1014, 1);
    // 两个高端端面隔着断口正对，但横向错开约一个车道（换道）。
    expect((launchEnd.z ?? 0)).toBeCloseTo(landing.left[0]!.z ?? 0, 0);
    expect(launch.left.at(-1)!.y!).toBeGreaterThan(landing.left[0]!.y!);
    expect(launch.right.at(-1)!.y!).toBeGreaterThan(landing.right[0]!.y!);

    // 两段坡道之间有飞越空隙。
    expect(landing.left[0]!.x!).toBeGreaterThan(launchEnd.x!);
  });

  it("端口与核心目录的直线路径一致，能无缝拼接", () => {
    const def = getPieceDef("musasabi-changer")!;
    const layout = buildPiecePreviewLayout(def);
    const solved = buildTrackLayout(layout);
    expect(solved.modules).toHaveLength(1);
    expect(solved.connections).toHaveLength(0);
    const module = solved.modules[0]!;
    expect(module.outlet.x - module.inlet.x).toBeCloseTo(360 * 1.2, 1);
    expect(module.outlet.y).toBeCloseTo(module.inlet.y, 1);
  });
});




