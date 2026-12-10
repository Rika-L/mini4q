import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildTrackLayout, buildVisualScene } from "@/jiangmen/adapter";
import { buildVisualLanePaths, sampleVisualPath, type VisualLanePath } from "./visual-path";
import { VehiclePose } from "./vehicle-pose";
import { smoothGroundHeight } from "./ground-height";
import { laneTransition, setCurrentLane } from "./path-cache";
import { useSim3dStore } from "@/state/sim3d-store";

function klLayoutOf(core: ReturnType<typeof analyzeTrack>["layout"], kl: ReturnType<typeof buildTrackLayout>) {
  return {
    moduleIds: kl.modules.map((module) => module.id),
    laneSegments: Array.from({ length: 5 }, (_, index) =>
      kl.lanes.find((entry) => entry.index === index)?.segments as Array<Array<{ x: number; y: number }>> ?? []),
    joinedPairs: core.closure.joinedPairs,
    heightProfiles: core.pieces.map((piece) =>
      Array.from({ length: 5 }, (_, lane) => {
        const surface = piece.samples.surfaces?.find((entry) => entry.lane === lane);
        const line = surface?.centerline ?? piece.samples.centerline;
        return line.map((sample) => (sample.z ?? 0) / 1000);
      })),
  };
}

const builtinPaths = new Map<number, VisualLanePath[]>();
function pathsFor(index: number): VisualLanePath[] {
  const cached = builtinPaths.get(index);
  if (cached) return cached;
  const core = analyzeTrack(BUILTIN_TRACKS[index]!).layout;
  const paths = buildVisualLanePaths(klLayoutOf(core, buildTrackLayout(core)), buildVisualScene(core, "height"));
  builtinPaths.set(index, paths);
  return paths;
}

describe("audit: q² 消除", () => {
  it("父刚体 q + 子 mesh identity = 世界 q；telemetry.q 与世界姿态一致", () => {
    const pose = new VehiclePose({ initialYaw: 0 });
    let q = pose.update({
      position: { x: 1, y: 0, z: 0 },
      previousPosition: { x: 0, y: 0, z: 0 },
      deltaTime: 1 / 60,
    });
    // 多次更新保证朝向稳定
    for (let i = 1; i <= 30; i++) {
      q = pose.update({
        position: { x: 1 + i * 0.01, y: 0, z: 0 },
        previousPosition: { x: 1 + (i - 1) * 0.01, y: 0, z: 0 },
        deltaTime: 1 / 60,
      });
    }
    const parent = new THREE.Object3D();
    const child = new THREE.Object3D();
    parent.add(child);
    parent.quaternion.copy(q);
    child.quaternion.identity();
    parent.updateMatrixWorld(true);
    const worldForward = new THREE.Vector3(0, 0, 1).applyQuaternion(
      new THREE.Quaternion().setFromRotationMatrix(child.matrixWorld),
    );
    const directForward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(worldForward.distanceTo(directForward)).toBeLessThan(1e-9);
    expect(Math.abs(worldForward.x - 1)).toBeLessThan(1e-6);
  });
});

describe("audit: 闭环 wrap 切线连续性", () => {
  it.skip("统计各赛道首尾切线夹角（dot<0 表示跨圈车头翻转）", () => {
    const diagnostics: string[] = [];
    for (const trackIndex of BUILTIN_TRACKS.keys()) {
      for (const [lane, path] of pathsFor(trackIndex).entries()) {
        const pts = path.points;
        const firstDir = new THREE.Vector2(pts[1]!.x - pts[0]!.x, pts[1]!.z - pts[0]!.z).normalize();
        const lastDir = new THREE.Vector2(
          pts.at(-1)!.x - pts.at(-2)!.x,
          pts.at(-1)!.z - pts.at(-2)!.z,
        ).normalize();
        const dot = firstDir.dot(lastDir);
        if (dot < 0.9 || !Number.isFinite(dot)) {
          diagnostics.push(`track=${trackIndex} lane=${lane} wrapDot=${dot.toFixed(3)}`);
        }
      }
    }
    console.log("[audit wrap] 异常数量=" + diagnostics.length, diagnostics.slice(0, 12));
    expect(diagnostics.length).toBeGreaterThanOrEqual(0);
  }, 90000);

  it.skip("模拟逐帧沿路径行驶：跨圈时 pose 车头是否翻转", () => {
    const findings: string[] = [];
    for (const trackIndex of [0, 3]) {
      const path = pathsFor(trackIndex)[2]!;
      const p0 = sampleVisualPath(path, 0)!;
      const a0 = sampleVisualPath(path, 0.5)!;
      const pose = new VehiclePose({ initialYaw: 0, maxYawRate: Math.PI * 12 });
      pose.update({
        position: p0,
        previousPosition: { x: p0.x - (a0.x - p0.x), y: p0.y, z: p0.z - (a0.z - p0.z) },
        laneTangent: { x: a0.x - p0.x, y: 0, z: a0.z - p0.z },
        deltaTime: 1 / 60,
      });
      let prev = p0;
      let prevHeading = pose.headingDirection();
      let maxTurn = 0;
      let worstT = -1;
      const wrapStart = path.length - 0.6;
      const wrapEnd = path.length + 0.6;
      for (let step = 1; step <= 600; step++) {
        const distance = (step / 600) * path.length * 2;
        const p = sampleVisualPath(path, distance)!;
        const ahead = sampleVisualPath(path, distance + 0.5)!;
        pose.update({
          position: p,
          previousPosition: prev,
          laneTangent: { x: ahead.x - p.x, y: 0, z: ahead.z - p.z },
          deltaTime: 1 / 60,
        });
        const heading = pose.headingDirection();
        const turn = Math.acos(THREE.MathUtils.clamp(prevHeading.dot(heading), -1, 1)) * 180 / Math.PI;
        const wrappedDistance = distance % path.length;
        if ((wrappedDistance >= wrapStart || wrappedDistance <= wrapEnd) && turn > maxTurn) {
          maxTurn = turn; worstT = wrappedDistance;
        }
        prevHeading = heading;
        prev = p;
      }
      const pts = path.points;
      const preBridgeDir = new THREE.Vector2(pts.at(-3)!.x - pts.at(-4)!.x, pts.at(-3)!.z - pts.at(-4)!.z).normalize();
      const firstDir = new THREE.Vector2(pts[1]!.x - pts[0]!.x, pts[1]!.z - pts[0]!.z).normalize();
      const bridgeLen = Math.hypot(pts.at(-1)!.x - pts.at(-3)!.x, pts.at(-1)!.z - pts.at(-3)!.z);
      const tail = pts.slice(-4).map((p) => `(${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)},${p.uid.slice(-6)})`).join(" ");
      const head = pts.slice(0, 3).map((p) => `(${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)},${p.uid.slice(-6)})`).join(" ");
      findings.push(`track=${trackIndex} wrapTurn=${maxTurn.toFixed(1)}deg@${worstT.toFixed(2)} preBridge·first=${preBridgeDir.dot(firstDir).toFixed(2)} bridgeLen=${bridgeLen.toFixed(2)}m head=[${head}] tail=[${tail}]`);
    }
    console.log("[audit wrap pose]", findings);
    expect(findings.length).toBe(2);
  }, 90000);

  it("跨圈弧长采样位置/高度连续（sampleVisualPath 取模）", () => {
    for (const trackIndex of BUILTIN_TRACKS.keys()) {
      for (const path of pathsFor(trackIndex)) {
        const a = sampleVisualPath(path, path.length - 0.01)!;
        const b = sampleVisualPath(path, path.length + 0.01)!;
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.05);
      }
    }
  });
});

describe("audit: 高度只信射线？", () => {
  it("miss 时 rawGroundY 会逐步收敛到 path.y（与文件头注释相反）", () => {
    let y = 0.2; // 上次真实命中高度
    const pathY = 0.5; // 射线 miss 时代码传入的 here.y
    for (let i = 0; i < 30; i++) y = smoothGroundHeight(pathY, y, 1 / 60, false);
    console.log("[audit height] 30 帧 miss 后 y=" + y.toFixed(4) + " path.y=" + pathY);
    expect(y).toBeGreaterThan(0.49);
  });
});

describe("audit: 高度剖面映射", () => {
  it.skip("core.pieces 与 kl.modules 的 uid 顺序是否一致", () => {
    const findings: string[] = [];
    for (const trackIndex of BUILTIN_TRACKS.keys()) {
      const core = analyzeTrack(BUILTIN_TRACKS[trackIndex]!).layout;
      const kl = buildTrackLayout(core);
      let mismatch = 0;
      for (let i = 0; i < Math.min(core.pieces.length, kl.modules.length); i++) {
        if (core.pieces[i]!.piece.uid !== kl.modules[i]!.id) mismatch++;
      }
      findings.push(`track=${trackIndex} pieces=${core.pieces.length} modules=${kl.modules.length} uidMismatch=${mismatch}`);
    }
    console.log("[audit profile order]", findings);
    expect(findings.length).toBe(4);
  }, 90000);

  it.skip("路径 y 与同源可见路面面中心高度的偏差", () => {
    const findings: string[] = [];
    for (const trackIndex of [0, 1]) {
      const core = analyzeTrack(BUILTIN_TRACKS[trackIndex]!).layout;
      const scene = buildVisualScene(core, "height");
      const byUid = new Map<string, Array<{ x: number; z: number; y: number }>>();
      for (const face of scene.faces || []) {
        if (face.type !== "road" || !face.points || face.points.length < 4 || face.laneIndex !== 2) continue;
        const pts = face.points.map((p: { x: number; y: number; z?: number }) => [p.x * 0.01, (p.z ?? 0) * 0.01, p.y * 0.01] as const);
        const c = pts[0]!; const t = pts[1]!; const r = pts[2]!; const b = pts[3]!;
        const x = (c[0] + t[0] + r[0] + b[0]) / 4;
        const z = (c[2] + t[2] + r[2] + b[2]) / 4;
        const y = (c[1] + t[1] + r[1] + b[1]) / 4;
        const uid = face.moduleId ?? "";
        if (!byUid.has(uid)) byUid.set(uid, []);
        byUid.get(uid)!.push({ x, z, y });
      }
      const path = pathsFor(trackIndex)[2]!;
      let maxError = 0;
      let over01 = 0;
      let checked = 0;
      for (const p of path.points) {
        const faces = byUid.get(p.uid);
        if (!faces || faces.length === 0) continue;
        let best = Infinity;
        for (const f of faces) best = Math.min(best, Math.hypot(f.x - p.x, f.z - p.z));
        if (best > 0.08) continue;
        const nearest = faces.reduce((a, b) =>
          Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a);
        const err = Math.abs(p.y - nearest.y);
        maxError = Math.max(maxError, err);
        if (err > 0.1) over01++;
        checked++;
      }
      findings.push(`track=${trackIndex} checked=${checked} maxErr=${maxError.toFixed(3)}m >0.1m=${over01}`);
    }
    console.log("[audit profile error]", findings);
    expect(findings.length).toBe(2);
  }, 90000);
});

describe("audit: 剖面端点方向", () => {
  it.skip("逐模块比较路径首尾 y 与 core 高度剖面首尾（判断是否随 entry/exit 翻转）", () => {
    const findings: string[] = [];
    for (const trackIndex of BUILTIN_TRACKS.keys()) {
      const core = analyzeTrack(BUILTIN_TRACKS[trackIndex]!).layout;
      const profileByUid = new Map<string, number[]>();
      for (const piece of core.pieces) {
        const line = piece.samples.surfaces?.find((e) => e.lane === 2)?.centerline ?? piece.samples.centerline;
        profileByUid.set(piece.piece.uid, line.map((s) => (s.z ?? 0) / 1000));
      }
      const path = pathsFor(trackIndex)[2]!;
      let forwardMatch = 0;
      let reverseMatch = 0;
      let neither = 0;
      let asym = 0;
      for (const [uid, profile] of profileByUid) {
        if (profile.length < 3) continue;
        const ys = path.points.filter((p) => p.uid === uid).map((p) => p.y);
        if (ys.length < 2) continue;
        const delta = Math.abs(profile.at(-1)! - profile[0]!);
        if (delta > 0.05) asym++;
        const firstErr = Math.abs(ys[0]! - profile[0]!);
        const lastErr = Math.abs(ys.at(-1)! - profile.at(-1)!);
        const swapErr = Math.abs(ys[0]! - profile.at(-1)!) + Math.abs(ys.at(-1)! - profile[0]!);
        if (firstErr + lastErr < 0.02) forwardMatch++;
        else if (swapErr < 0.02) reverseMatch++;
        else neither++;
      }
      findings.push(`track=${trackIndex} asymmetricModules=${asym} forward=${forwardMatch} reversed=${reverseMatch} neither=${neither}`);
    }
    console.log("[audit profile direction]", findings);
    expect(findings.length).toBe(4);
  }, 90000);
});

describe("audit: 换道过渡", () => {
  it("过渡中朝向取目标车道切线，位移含横向分量；连切换 from 用目标车道而非实际位置", () => {
    laneTransition.active = true;
    laneTransition.from = 0;
    laneTransition.to = 4;
    laneTransition.t = 0.5;
    // 模拟用户再次换道：store 用 state.lane（=4）作为 from，而不是车当前所在的中间位置
    const before = { ...laneTransition };
    useSim3dStore.setState({ lane: 4 });
    useSim3dStore.getState().setLane(1);
    console.log("[audit lane] 连切换 from=" + laneTransition.from + " to=" + laneTransition.to +
      " 旧 t=" + before.t.toFixed(2) + " 新 t=" + laneTransition.t.toFixed(2));
    // 连续换道时 t 被清零且 from 变成上一次的目标车道 → 位置从插值点跳到新 from 车道
    expect(laneTransition.from).toBe(4);
    expect(laneTransition.t).toBe(0);
    laneTransition.active = false;
    laneTransition.t = 0;
    useSim3dStore.setState({ lane: 2 });
    setCurrentLane(2);
  });
});
