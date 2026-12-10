import { expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildVisualScene } from "@/jiangmen/adapter";
import { RoadHeightProbe } from "./road-height";

it("核心剖面与可见路面在多层赛道差异巨大，车必须以可见路面为准", () => {
  for (const track of BUILTIN_TRACKS) {
    const core = analyzeTrack(track).layout;
    const scene = buildVisualScene(core, "height");
    const probe = new RoadHeightProbe(scene);
    // 取核心剖面点，比较核心高度与可见路面高度
    let diffOver01 = 0, diffOver05 = 0, total = 0, maxDiff = 0;
    for (const piece of core.pieces) {
      for (const sample of piece.samples.centerline) {
        const x = sample.x / 100, z = sample.y / 100;
        const coreY = (sample.z ?? 0) / 1000;
        const hit = probe.query(x, z, coreY + 2.5, 5);
        if (!hit) continue;
        total++;
        const diff = Math.abs(hit.y - coreY);
        if (diff > 0.1) diffOver01++;
        if (diff > 0.5) diffOver05++;
        maxDiff = Math.max(maxDiff, diff);
      }
    }
    console.log(`${track.name}: core-vs-visible diff>0.1m=${diffOver01}/${total} (${(diffOver01/total*100).toFixed(1)}%) >0.5m=${diffOver05} max=${maxDiff.toFixed(2)}m`);
    if (track.name.includes("峡谷")) {
      // 证明核心剖面与可见路面不同源：多层拱桥处设计高度在拱顶，车实际走地面
      expect(diffOver05).toBeGreaterThan(0);
    }
  }
}, 120000);
