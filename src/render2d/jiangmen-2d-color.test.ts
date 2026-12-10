import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout, TRACK_CATALOG } from "@/jiangmen/adapter";
import { prepareVisualLayout } from "@/jiangmen/visual-layout";
import { heightColor } from "./height-color";

/**
 * 2D 高度色必须与视觉几何的真实高度一致：
 * - 被横坡弯道抬高的直道按真实高度取色，而非求解层标称海拔
 * - 斜面（横坡弯、坡道）沿行进方向随真实高度渐变
 */
describe("2D 高度色取视觉几何真实高度", () => {
  const visualProfile = (defId: string, reverse = false) => {
    const piece = createPiece(defId);
    if (reverse) piece.reverse = true;
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    const kl = buildTrackLayout(layout, TRACK_CATALOG);
    const visual = prepareVisualLayout(kl, TRACK_CATALOG);
    const mesh = visual.meshes[0]!;
    return {
      from: (mesh.left[0]!.z + mesh.right[0]!.z) / 2 / 0.12,
      to: (mesh.left.at(-1)!.z + mesh.right.at(-1)!.z) / 2 / 0.12,
      solvedIn: (kl.modules[0]!.inlet.z ?? 0) / 0.12,
    };
  };

  it("发夹弯中被抬高的直道：视觉高度明显高于求解层海拔", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("bank-20"),
        createPiece("bank-corner-20"),
        createPiece("straight-full"),
      ],
    };
    const kl = buildTrackLayout(buildLayout(track), TRACK_CATALOG);
    const visual = prepareVisualLayout(kl, TRACK_CATALOG);
    const straight = kl.modules[2]!;
    const vm = visual.modules.find((item: { id: string }) => item.id === straight.id)! as { inlet: { z: number } };
    expect((vm.inlet.z - (straight.inlet.z ?? 0)) / 0.12).toBeGreaterThan(100);
  });

  it("接到上坡后的反接下坡：行进方向高度下降", () => {
    const pieces = [createPiece("bank-20")];
    const down = createPiece("bank-20");
    down.reverse = true;
    pieces.push(down);
    const kl = buildTrackLayout(buildLayout({ ...createTrack(), pieces }), TRACK_CATALOG);
    const visual = prepareVisualLayout(kl, TRACK_CATALOG);
    const reversed = kl.modules[1]!;
    expect(reversed.portsReversed).toBe(true);
    const mesh = visual.meshes.find((item: { moduleId: string }) => item.moduleId === reversed.id)!;
    const sampleFrom = (mesh.left[0]!.z + mesh.right[0]!.z) / 2 / 0.12;
    const sampleTo = (mesh.left.at(-1)!.z + mesh.right.at(-1)!.z) / 2 / 0.12;
    // 采样顺序是 0→106，但反接后行进方向相反：取色应沿 106→0 下降
    expect(sampleTo).toBeGreaterThan(sampleFrom);
    const colorFrom = heightColor(sampleTo);
    const colorTo = heightColor(sampleFrom);
    expect(colorFrom).not.toBe(colorTo);
  });

  it("高度色按真实高度插值：直道整段同色，斜面两端不同色", () => {
    const straight = visualProfile("straight-full");
    expect(heightColor(straight.from)).toBe(heightColor(straight.to));
    const slope = visualProfile("bank-20");
    expect(heightColor(slope.from)).not.toBe(heightColor(slope.to));
  });
});
