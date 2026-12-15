import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld } from "./collision";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, startPoseFromScene, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";

function boxScene(): KLVisualScene {
  // Junction units are cm; the test road is long enough for a full run.
  const road = (lane: number, z0: number, z1: number) => ({
    type: "road", moduleId: `road-${lane}`, laneIndex: lane,
    points: [
      { x: -5000, y: z0, z: 0 }, { x: 5000, y: z0, z: 0 },
      { x: 5000, y: z1, z: 0 }, { x: -5000, y: z1, z: 0 },
    ],
    color: "#fff",
  });
  const wall = (side: number) => ({
    type: "wall", moduleId: `wall-${side}`, laneIndex: 0,
    points: [
      { x: -5000, y: side * 30, z: 0 }, { x: 5000, y: side * 30, z: 0 },
      { x: 5000, y: side * 30, z: 10 }, { x: -5000, y: side * 30, z: 10 },
    ],
    color: "#fff",
  });
  return {
    faces: [road(0, -30, -18), road(1, -18, -6), road(2, -6, 6), road(3, 6, 18), road(4, 18, 30), wall(-1), wall(1)],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -5000, maxX: 5000, minY: -30, maxY: 30 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("lane-free vehicle physics", () => {
  it("update 忽略非有限帧时长并保持物理累加器可用", () => {
    const vehicle = new VehicleSimulation(boxScene());
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, 0);
    vehicle.setPlaying(true);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      vehicle.update(bad);
    }
    const internals = vehicle as unknown as { accumulator: number };
    expect(Number.isFinite(internals.accumulator)).toBe(true);
    for (let frame = 0; frame < 60; frame++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(Number.isFinite(state.distance)).toBe(true);
    expect(Number.isFinite(state.position.x + state.position.y + state.position.z)).toBe(true);
    expect(state.distance).toBeGreaterThan(0);
  });

  it("插值渲染姿态时非有限朝向不会污染四元数", () => {
    const vehicle = new VehicleSimulation(boxScene());
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, 0);
    vehicle.update(1 / 240);
    const internals = vehicle as unknown as {
      prevStepPose: { position: { x: number; y: number; z: number }; yaw: number; pitch: number; roll: number } | null;
      state: { yaw: number; pitch: number; roll: number };
      accumulator: number;
    };
    expect(internals.prevStepPose).not.toBeNull();
    const previousPose = internals.prevStepPose!;
    const originalPreviousYaw = previousPose.yaw;
    const originalCurrentYaw = internals.state.yaw;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const [previousYaw, currentYaw] of [
        [bad, originalCurrentYaw],
        [originalPreviousYaw, bad],
        [bad, bad],
      ]) {
        previousPose.yaw = previousYaw;
        internals.state.yaw = currentYaw;
        const pose = vehicle.getRenderPose();
        for (const component of pose.quaternion) expect(Number.isFinite(component)).toBe(true);
        expect(Math.hypot(...pose.quaternion)).toBeCloseTo(1, 5);
      }
    }
    previousPose.yaw = originalPreviousYaw;
    internals.state.yaw = originalCurrentYaw;
  });

  it("渲染位姿的首帧与传送快照忽略非有限姿态，不把 NaN 写进四元数", () => {
    const badValues = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    const internalsOf = (vehicle: VehicleSimulation) => vehicle as unknown as {
      state: { position: { x: number; y: number; z: number }; yaw: number; pitch: number; roll: number };
      prevStepPose: { position: { x: number; y: number; z: number } } | null;
    };
    const expectFinite = (vehicle: VehicleSimulation) => {
      const pose = vehicle.getRenderPose();
      for (const component of pose.quaternion) expect(Number.isFinite(component)).toBe(true);
      expect(Math.hypot(...pose.quaternion)).toBeCloseTo(1, 5);
      expect(Number.isFinite(pose.pitch)).toBe(true);
      expect(Number.isFinite(pose.roll)).toBe(true);
    };

    // 首帧（无上一子步位姿）走 writeStateQuaternion 直接快照分支
    for (const bad of badValues) {
      const fresh = new VehicleSimulation(boxScene());
      const state = internalsOf(fresh).state;
      state.yaw = bad;
      state.pitch = bad;
      state.roll = bad;
      expectFinite(fresh);
    }

    // 传送跳变（位移超过 0.25m）走同一分支
    const jumped = new VehicleSimulation(boxScene());
    jumped.reset({ x: 0, y: 0.045, z: 0 }, 0);
    jumped.update(1 / 240);
    expect(internalsOf(jumped).prevStepPose).not.toBeNull();
    for (const bad of badValues) {
      const internals = internalsOf(jumped);
      internals.state.position.x = 100;
      internals.state.yaw = bad;
      internals.state.pitch = bad;
      internals.state.roll = bad;
      expectFinite(jumped);
    }
  });

  it("渲染位姿快照忽略非有限位置，不让 NaN/Infinity 污染车体坐标", () => {
    const badValues = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const bad of badValues) {
      const fresh = new VehicleSimulation(boxScene());
      const freshInternals = fresh as unknown as { state: { position: { x: number; y: number; z: number } } };
      freshInternals.state.position.x = bad;
      const firstPose = fresh.getRenderPose();
      for (const value of [firstPose.position.x, firstPose.position.y, firstPose.position.z]) {
        expect(Number.isFinite(value), `first frame ${bad}`).toBe(true);
      }

      const interpolated = new VehicleSimulation(boxScene());
      interpolated.reset({ x: 0, y: 0.045, z: 0 }, 0);
      interpolated.update(1 / 240);
      const internals = interpolated as unknown as { state: { position: { x: number; y: number; z: number } } };
      internals.state.position.y = bad;
      const pose = interpolated.getRenderPose();
      for (const value of [pose.position.x, pose.position.y, pose.position.z]) {
        expect(Number.isFinite(value), `interpolated ${bad}`).toBe(true);
      }
    }
  });

  it("非有限出生提示回退到原点最近面而不是第一个面", () => {
    const road = (id: string, x: number) => ({
      type: "road", moduleId: id, laneIndex: 2, color: "#fff",
      // nearSide is at x/UNIT_SCALE in scene units; place one face far and one at the origin.
      points: [
        { x: x * 100, y: -20, z: 0 }, { x: (x + 1) * 100, y: -20, z: 0 },
        { x: (x + 1) * 100, y: 20, z: 0 }, { x: x * 100, y: 20, z: 0 },
      ],
    });
    const scene = {
      faces: [road("far", 800), road("near", 0)],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 90000, minY: -20, maxY: 20 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;
    const expected = startPoseForLane(scene, 2, { hint: { x: 0, z: 0 } });
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(startPoseForLane(scene, 2, { hint: { x: bad, z: 0 } })).toEqual(expected);
      expect(startPoseForLane(scene, 2, { hint: { x: 0, z: bad } })).toEqual(expected);
    }
  });

  it("clears absolute event timers on reset", () => {
    const vehicle = new VehicleSimulation(boxScene());
    const internals = vehicle as unknown as {
      guideSuppressedUntil: number;
      lastWallEvent: number;
      lastLandingEvent: number;
    };
    internals.guideSuppressedUntil = 12;
    internals.lastWallEvent = 8;
    internals.lastLandingEvent = 10;
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, 0);
    expect(internals.guideSuppressedUntil).toBe(-Infinity);
    expect(internals.lastWallEvent).toBe(-Infinity);
    expect(internals.lastLandingEvent).toBe(-Infinity);
  });

  it("reset 忽略非有限重生位姿，避免整车状态永久变成 NaN", () => {
    const vehicle = new VehicleSimulation(boxScene());
    const spawn = { x: 1, y: 0.045, z: 2 };
    vehicle.reset(spawn, 0);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      vehicle.reset({ ...spawn, x: bad }, 0);
      expect(vehicle.getState().position.x).toBe(spawn.x);
      vehicle.reset({ ...spawn, y: bad }, 0);
      expect(vehicle.getState().position.y).toBe(spawn.y);
      vehicle.reset({ ...spawn, z: bad }, 0);
      expect(vehicle.getState().position.z).toBe(spawn.z);
      vehicle.reset(spawn, bad);
      expect(vehicle.getState().yaw).toBe(0);
    }
    const state = vehicle.getState();
    expect(Number.isFinite(state.position.x + state.position.y + state.position.z + state.yaw)).toBe(true);
    vehicle.setPlaying(true);
    for (let frame = 0; frame < 60; frame++) vehicle.update(1 / 60);
    const after = vehicle.getState();
    expect(Number.isFinite(after.distance)).toBe(true);
    expect(Number.isFinite(after.position.x + after.position.y + after.position.z)).toBe(true);
    expect(Number.isFinite(after.yaw + after.yawRate + after.speed)).toBe(true);
  });

  it("reset 容忍畸形重生输入，不让仿真中断或写入非有限状态", () => {
    const vehicle = new VehicleSimulation(boxScene());
    const spawn = { x: 1, y: 0.045, z: 2 };
    vehicle.reset(spawn, 0.4);

    expect(() => vehicle.reset(null as never, "bad" as never)).not.toThrow();
    expect(vehicle.getState().position).toEqual(spawn);
    expect(vehicle.getState().yaw).toBeCloseTo(0.4, 6);

    expect(() => vehicle.reset({ x: 9 } as never, 0.8)).not.toThrow();
    expect(vehicle.getState().position).toEqual({ x: 9, y: spawn.y, z: spawn.z });
    expect(vehicle.getState().yaw).toBeCloseTo(0.8, 6);

    vehicle.setPlaying(true);
    for (let frame = 0; frame < 60; frame++) vehicle.update(1 / 60);
    const after = vehicle.getState();
    for (const value of [after.position.x, after.position.y, after.position.z, after.yaw, after.distance]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("reports the true impact speed in landing events", () => {
    const scene = boxScene();
    const vehicle = new VehicleSimulation(scene);
    // Drop straight down from rest well above the road; the landing event
    // must include the downward impact speed, not report ~0 after the
    // vertical velocity was zeroed on contact.
    vehicle.reset({ x: 0, y: 5, z: 0 }, 0);
    vehicle.update(0);
    let landing: { speed: number } | null = null;
    for (let step = 0; step < 180 && !landing; step++) {
      const batch = vehicle.update(1 / 60);
      landing = batch.find((event) => event.type === "landing") ?? null;
    }
    expect(landing, "emits a landing event").not.toBeNull();
    expect(landing!.speed, "impact speed reflects the fall").toBeGreaterThan(2);
  });

  it("keeps rolling speed after scraping a wall", () => {
    // On the 111 track lane 1 scrapes walls through the corners. A second
    // per-substep tangential damping on top of CollisionWorld's wallFriction
    // used to bleed the car down to ~2.5 m/s here; sliding along the guide
    // should keep it above 2.8 m/s.
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 1, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 1);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    for (let step = 0; step < 20 * 60; step++) vehicle.update(1 / 60);
    expect(vehicle.getState().speed, "keeps speed after wall scrapes").toBeGreaterThan(2.8);
  });

  it("bleeds horizontal speed while airborne via air drag", () => {
    // A short elevated road: the car accelerates, runs off the edge and flies.
    // Landing distance should shrink as air drag increases.
    const scene = {
      faces: [{
        type: "road", moduleId: "cliff", laneIndex: 2, color: "#fff",
        points: [
          { x: 0, y: -200, z: 200 }, { x: 120, y: -200, z: 200 },
          { x: 120, y: 200, z: 200 }, { x: 0, y: 200, z: 200 },
        ],
      }],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 120, minY: -200, maxY: 200 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;

    const flyDistance = (dragCoefficient: number): number => {
      const vehicle = new VehicleSimulation(scene, { dragCoefficient });
      vehicle.reset({ x: 0, y: 2.045, z: 0 }, Math.PI / 2);
      vehicle.setPlaying(true);
      let leftRoad = false;
      for (let step = 0; step < 240; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (!state.grounded) leftRoad = true;
        if (leftRoad && !state.grounded && state.position.y < 1.0) return state.position.x;
      }
      return vehicle.getState().position.x;
    };

    const dragDistance = flyDistance(0.05);
    const noDragDistance = flyDistance(0);
    expect(dragDistance).toBeLessThan(noDragDistance);
  });

  it("levels the body roll and pitch while airborne", () => {
    const scene = boxScene();
    const vehicle = new VehicleSimulation(scene);
    // Start high above the road with a tilted attitude; there is no surface
    // under the wheels, so the body should relax toward level while falling.
    vehicle.reset({ x: 0, y: 8, z: 0 }, 0);
    vehicle.setPlaying(true);
    const tilted = vehicle as unknown as { state: { roll: number; pitch: number } };
    tilted.state.roll = 0.15;
    tilted.state.pitch = -0.12;
    for (let step = 0; step < 60; step++) vehicle.update(1 / 60);
    expect(Math.abs(vehicle.getState().roll)).toBeLessThan(0.02);
    expect(Math.abs(vehicle.getState().pitch)).toBeLessThan(0.02);
  });

  it("leans the body outward while cornering", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const lane = 2;
    const pose = startPoseForLane(scene, lane, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    let corneringRoll = 0;
    let sawCorner = false;
    for (let step = 0; step < 16 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      if (Math.abs(state.yawRate) > 0.5 && state.speed > 1) {
        sawCorner = true;
        corneringRoll = Math.max(corneringRoll, Math.abs(state.roll));
      }
    }
    expect(sawCorner, "encounters a corner").toBe(true);
    expect(corneringRoll, "leans visibly through corners").toBeGreaterThan(0.02);
  });

  it("reports yaw rate that matches the heading change from guidance", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 2, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    // Use a single physics substep so the reported rate and the observed
    // heading change cover exactly the same integration interval.
    const dt = 1 / 240;
    let previousYaw = pose.yaw;
    let worstGap = 0;
    let strongTurns = 0;
    for (let step = 0; step < 12 * 240; step++) {
      vehicle.update(dt);
      const state = vehicle.getState();
      let delta = state.yaw - previousYaw;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      const actual = delta / dt;
      previousYaw = state.yaw;
      if (Math.abs(actual) > 1) {
        strongTurns++;
        worstGap = Math.max(worstGap, Math.abs(Math.abs(state.yawRate) - Math.abs(actual)));
      }
    }
    expect(strongTurns, "encounters guide-driven turns").toBeGreaterThan(0);
    expect(worstGap, "reported yaw rate tracks real heading change").toBeLessThan(0.1);
  });

  it("starts on the visible road and accelerates along its own heading", () => {
    const scene = boxScene();
    const start = startPoseFromScene(scene);
    expect(start).not.toBeNull();
    const vehicle = new VehicleSimulation(scene);
    vehicle.reset(start!.position, start!.yaw);
    vehicle.setPlaying(true);
    // The synthetic quads run along +X; the initial heading comes from the visible geometry.
    expect(start!.yaw).toBeCloseTo(Math.PI / 2, 6);
    for (let i = 0; i < 240; i++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(state.position.x).toBeGreaterThan(start!.position.x + 0.5);
    expect(state.speed).toBeGreaterThan(0.5);
    expect(state.position.y).toBeGreaterThan(-0.1);
  });

  it("keeps the car inside the walls when it scrapes a corner", () => {
    const scene = boxScene();
    const vehicle = new VehicleSimulation(scene);
    // Aim diagonally into the right wall; the physical wall must constrain it.
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 4);
    vehicle.setPlaying(true);
    for (let i = 0; i < 240; i++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(Math.abs(state.position.z)).toBeLessThan(0.6);
    expect(state.distance).toBeGreaterThan(0.3);
  });

  it("falls under gravity when there is no road below", () => {
    const scene = boxScene();
    const vehicle = new VehicleSimulation(scene);
    vehicle.reset({ x: 0, y: 2, z: 0 }, 0);
    vehicle.setPlaying(true);
    for (let i = 0; i < 30; i++) vehicle.update(1 / 60);
    expect(vehicle.getState().position.y).toBeLessThan(1.5);
  });

  it("runs on built-in tracks containing reversed pieces without a lane path", () => {
    for (const track of BUILTIN_TRACKS.slice(0, 5)) {
      const scene = buildVisualScene(analyzeTrack(track).layout, "height");
      const vehicle = new VehicleSimulation(scene);
      const start = startPoseFromScene(scene);
      expect(start).not.toBeNull();
      vehicle.reset(start!.position, start!.yaw);
      vehicle.setPlaying(true);
      for (let i = 0; i < 120; i++) vehicle.update(1 / 60);
      const state = vehicle.getState();
      expect(Number.isFinite(state.position.x + state.position.y + state.position.z)).toBe(true);
      expect(state.distance).toBeGreaterThan(0.1);
    }
  }, 30000);

  it("treats reversed pieces as ordinary geometry", () => {
    const withReversed = BUILTIN_TRACKS.filter((track) => track.pieces.some((piece) => piece.reverse));
    expect(withReversed.length).toBeGreaterThan(0);
    for (const track of withReversed.slice(0, 3)) {
      const scene = buildVisualScene(analyzeTrack(track).layout, "height");
      const vehicle = new VehicleSimulation(scene);
      const start = startPoseFromScene(scene)!;
      vehicle.reset(start.position, start.yaw);
      vehicle.setPlaying(true);
      for (let step = 0; step < 60; step++) vehicle.update(1 / 60);
      const state = vehicle.getState();
      expect(Number.isFinite(state.distance)).toBe(true);
      expect(state.distance).toBeGreaterThan(0);
    }
  });

  it("collision world only indexes road and wall triangles", () => {
    const scene = boxScene();
    scene.faces.push({ type: "road-paint", points: scene.faces[0]!.points, color: "#fff" });
    const world = new CollisionWorld(scene);
    expect(world.triangles.length).toBe(14);
    expect(world.triangles.every((triangle) => triangle.kind === "road" || triangle.kind === "wall")).toBe(true);
  });

  it("collision world skips faces with non-finite vertices", () => {
    const scene = boxScene();
    const valid = scene.faces[0]!;
    const invalid = {
      ...valid,
      moduleId: "invalid",
      points: valid.points.map((point, index) => index === 0 ? { ...point, x: Number.NaN } : point),
    };
    const world = new CollisionWorld({ ...scene, faces: [invalid, ...scene.faces.slice(1)] } as KLVisualScene);
    expect(world.triangles.length).toBe(12);
    expect(world.triangles.every((triangle) =>
      Number.isFinite(triangle.minX + triangle.maxX + triangle.minY + triangle.maxY + triangle.minZ + triangle.maxZ))).toBe(true);
  });
});
