import { describe, expect, it, vi } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import type { KLVisualScene } from "@/jiangmen/types";
import { CorridorGuide } from "./corridor";
import { CollisionWorld } from "./collision";
import track111 from "./fixtures/track-111.json";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
const changerUid = "mxfjivju-q9i9oqq0";

/** Near-coplanar wall normals must stay flipped towards the car, otherwise the tangent yaw flips. */
describe("near-coplanar wall contact", () => {
  it("returns a normal pointing from the wall toward the car", () => {
    const scene = {
      faces: [{
        type: "wall",
        moduleId: "thin-wall",
        laneIndex: null,
        points: [
          { x: 1, y: -100, z: 0 }, { x: 1, y: 100, z: 0 },
          { x: 1, y: 100, z: 100 }, { x: 1, y: -100, z: 100 },
        ],
      }],
    } as unknown as KLVisualScene;
    // Use the scene shape consumed by CollisionWorld directly.
    const world = new CollisionWorld(scene as never);
    const result = world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, { x: -1, y: 0, z: 0 }, 0.055, 0.08, 0.02, 1 / 240, 0.6);
    expect(result.contacts).toBeGreaterThan(0);
    expect(result.normal).not.toBeNull();
    expect(result.normal!.x).toBeGreaterThan(0.9);
  });

});

describe("111 wall-contact regression", () => {
  it("keeps wall contact state finite across frames", () => {
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 4);
    const pose = startPoseForLane(scene, 4, { startUid })!;
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    for (let step = 0; step < 600; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      expect(Number.isFinite(state.wallContacts)).toBe(true);
      expect(Number.isFinite(state.wallImpulse)).toBe(true);
      expect(state.wallContacts).toBeGreaterThanOrEqual(0);
      expect(state.wallImpulse).toBeGreaterThanOrEqual(0);
    }
    const telemetry = vehicle.getFrameTelemetry();
    expect(Number.isFinite(telemetry.wallContacts)).toBe(true);
    expect(Number.isFinite(telemetry.wallImpulse)).toBe(true);
  });

  it("recovers from a low-speed wall wedge without staying stopped", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.setParams({ engineForce: 0.25, stallForce: 1 });
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let longestStop = 0;
      let stop = 0;
      for (let step = 0; step < 8 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (Math.hypot(state.velocity.x, state.velocity.z) < 0.04) {
          stop++;
          longestStop = Math.max(longestStop, stop);
        } else {
          stop = 0;
        }
      }
      expect(longestStop, `lane ${lane} recovers from a low-speed stall`).toBeLessThan(120);
      expect(vehicle.getState().distance, `lane ${lane} keeps moving`).toBeGreaterThan(2);
    }
  }, 60000);

  it("keeps every lane on the road through the changer", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let airborne = 0;
      let changerFrames = 0;
      for (let step = 0; step < 16 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (!state.grounded) airborne++;
        if (state.uid === changerUid) changerFrames++;
      }
      expect(changerFrames, `lane ${lane} reached the changer`).toBeGreaterThan(0);
      expect(airborne, `lane ${lane} stayed on the road`).toBeLessThan(30);
    }
  });

  it("refreshes the wall progress direction from the corridor while stuck", () => {
    const wallScene = {
      faces: [
        {
          type: "road", moduleId: "road", laneIndex: 2, drivable: true, color: "#fff",
          points: [
            { x: -100, y: -100, z: 0 }, { x: 100, y: -100, z: 0 },
            { x: 100, y: 100, z: 0 }, { x: -100, y: 100, z: 0 },
          ],
        },
        {
          type: "wall", moduleId: "wall", laneIndex: null, color: "#fff",
          points: [
            { x: 100, y: -100, z: 0 }, { x: 100, y: -100, z: 100 },
            { x: 100, y: 100, z: 100 }, { x: 100, y: 100, z: 0 },
          ],
        },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;
    const guide = CorridorGuide.build(wallScene);
    const originalTargetAhead = guide.targetAhead.bind(guide);
    const vehicle = new VehicleSimulation(wallScene, {}, guide);
    vehicle.reset({ x: 0.9, y: 0.045, z: 0 }, 0);
    vehicle.setPlaying(true);
    vi.spyOn(guide, "targetAhead").mockImplementation(
      (position, lookahead, heading, carY) => lookahead === 1.1 && carY === position.y
        ? { x: position.x, y: position.y, z: position.z + 1 }
        : originalTargetAhead(position, lookahead, heading, carY),
    );

    const internals = vehicle as unknown as {
      state: { time: number; position: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } };
      wallRecoveryUntil: number;
      wallProgressIntent: { x: number; z: number } | null;
      nextWallIntentRefresh: number;
    };
    internals.wallRecoveryUntil = 0.25;
    internals.state.time = 0;
    const staySlow = () => {
      internals.state.velocity = { x: 0, y: 0, z: 0 };
    };

    staySlow();
    vehicle.update(1 / 60);
    expect(internals.wallProgressIntent).toEqual({ x: 0, z: 1 });
    const refreshAfterFirstFrame = internals.nextWallIntentRefresh;
    expect(refreshAfterFirstFrame, "wall intent refresh is throttled for 100ms").toBeCloseTo(0.1, 6);

    for (let step = 0; step < 5; step++) {
      staySlow();
      vehicle.update(1 / 60);
    }
    expect(internals.nextWallIntentRefresh, "wall intent query stays bounded to 10 Hz").toBe(refreshAfterFirstFrame);

    for (let step = 0; step < 2; step++) {
      staySlow();
      vehicle.update(1 / 60);
    }
    expect(internals.nextWallIntentRefresh, "wall intent refreshes after the throttle window").toBeGreaterThan(refreshAfterFirstFrame);

    internals.state.velocity = { x: 1, y: 0, z: 0 };
    vehicle.update(1 / 60);
    expect(internals.wallProgressIntent, "moving cars clear the cached wall intent").toBeNull();

    internals.state.velocity = { x: 0, y: 0, z: 0 };
    internals.wallRecoveryUntil = 0;
    internals.state.time = 1.5;
    internals.nextWallIntentRefresh = 0.9;
    internals.wallProgressIntent = { x: 0, z: 1 };
    internals.state.position = { x: 0.5, y: 0.045, z: 0 };
    vehicle.update(1 / 60);
    internals.state.position = { x: 0.5, y: 0.045, z: 0 };
    internals.state.velocity = { x: 0, y: 0, z: 0 };
    vehicle.update(1 / 60);
    expect(internals.wallProgressIntent, "stale intent expires after leaving the wall").toBeNull();
  });

  it("uses the refreshed wall intent instead of a stale guide heading", () => {
    const wallScene = {
      faces: [
        {
          type: "road", moduleId: "road", laneIndex: 2, drivable: true, color: "#fff",
          points: [
            { x: -100, y: -100, z: 0 }, { x: 100, y: -100, z: 0 },
            { x: 100, y: 100, z: 0 }, { x: -100, y: 100, z: 0 },
          ],
        },
        {
          type: "wall", moduleId: "wall", laneIndex: null, color: "#fff",
          points: [
            { x: 100, y: -100, z: 0 }, { x: 100, y: -100, z: 100 },
            { x: 100, y: 100, z: 100 }, { x: 100, y: 100, z: 0 },
          ],
        },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;
    const guide = CorridorGuide.build(wallScene);
    const vehicle = new VehicleSimulation(wallScene, {}, guide);
    vehicle.reset({ x: 0.955, y: 0.045, z: 0 }, 0.1);
    vehicle.setPlaying(true);

    const internals = vehicle as unknown as {
      state: {
        time: number;
        velocity: { x: number; y: number; z: number };
        wallContacts: number;
        wallTangentYawDelta: number;
      };
      guideTargetYaw: number | null;
      wallRecoveryUntil: number;
      wallProgressIntent: { x: number; z: number } | null;
      nextWallIntentRefresh: number;
    };
    internals.state.time = 0.1;
    internals.state.velocity = { x: 0.02, y: 0, z: 0.08 };
    internals.guideTargetYaw = 0.1;
    internals.wallProgressIntent = { x: 0, z: -1 };
    internals.wallRecoveryUntil = 0.5;
    internals.nextWallIntentRefresh = Number.POSITIVE_INFINITY;

    vehicle.update(1 / 60);

    expect(internals.state.wallContacts, "car is actually touching the wall").toBeGreaterThan(0);
    expect(internals.state.wallTangentYawDelta, "turns toward the refreshed corridor intent").toBeGreaterThan(1e-4);
  });

  it("refreshes intent after a wall contact that ends before the frame boundary", () => {
    const wallScene = {
      faces: [
        {
          type: "road", moduleId: "road", laneIndex: 2, drivable: true, color: "#fff",
          points: [
            { x: -100, y: -100, z: 0 }, { x: 100, y: -100, z: 0 },
            { x: 100, y: 100, z: 0 }, { x: -100, y: 100, z: 0 },
          ],
        },
        {
          type: "wall", moduleId: "wall", laneIndex: null, color: "#fff",
          points: [
            { x: 100, y: -100, z: 0 }, { x: 100, y: -100, z: 100 },
            { x: 100, y: 100, z: 100 }, { x: 100, y: 100, z: 0 },
          ],
        },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;
    const guide = CorridorGuide.build(wallScene);
    const originalTargetAhead = guide.targetAhead.bind(guide);
    vi.spyOn(guide, "targetAhead").mockImplementation(
      (position, lookahead, heading, carY) => lookahead === 1.1 && carY === position.y
        ? { x: position.x, y: position.y, z: position.z + 1 }
        : originalTargetAhead(position, lookahead, heading, carY),
    );
    const vehicle = new VehicleSimulation(wallScene, {}, guide);
    vehicle.reset({ x: 0.9, y: 0.045, z: 0 }, 0);
    vehicle.setPlaying(true);
    const internals = vehicle as unknown as {
      state: { velocity: { x: number; y: number; z: number } };
      frameWallContacts: number;
      wallRecoveryUntil: number;
      wallProgressIntent: { x: number; z: number } | null;
      nextWallIntentRefresh: number;
    };
    internals.wallRecoveryUntil = 0;
    internals.frameWallContacts = 1;
    internals.wallProgressIntent = null;
    internals.nextWallIntentRefresh = 0;

    internals.state.velocity = { x: 0, y: 0, z: 0 };
    vehicle.update(1 / 240);

    expect(internals.frameWallContacts, "final substep has no contact").toBe(0);
    expect(internals.wallProgressIntent, "aggregated contact still refreshes intent").toEqual({ x: 0, z: 1 });
  });

  it.runIf(process.env.SIM_LONG_TESTS === "1")(
    "recovers from head-on wall stalls at normal speed",
    () => {
      for (let lane = 0; lane < 5; lane++) {
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const pose = startPoseForLane(scene, lane, { startUid })!;
        const vehicle = new VehicleSimulation(scene, {}, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let longestSlowRun = 0;
        let slowRun = 0;
        for (let step = 0; step < 24 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
            slowRun++;
            longestSlowRun = Math.max(longestSlowRun, slowRun);
          } else {
            slowRun = 0;
          }
        }
        expect(longestSlowRun, `lane ${lane} never wedges at a wall`).toBeLessThan(180);
      }
    },
    120000,
  );

  it("uses a faster along-wall gain during the real-impact recovery window", () => {
    const wallScene = {
      faces: [
        {
          type: "road", moduleId: "road", laneIndex: 2, drivable: true, color: "#fff",
          points: [
            { x: -100, y: -100, z: 0 }, { x: 100, y: -100, z: 0 },
            { x: 100, y: 100, z: 0 }, { x: -100, y: 100, z: 0 },
          ],
        },
        {
          type: "wall", moduleId: "wall", laneIndex: null, color: "#fff",
          points: [
            { x: 100, y: -100, z: 0 }, { x: 100, y: -100, z: 100 },
            { x: 100, y: 100, z: 100 }, { x: 100, y: 100, z: 0 },
          ],
        },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;
    const guide = CorridorGuide.build(wallScene);
    const vehicle = new VehicleSimulation(wallScene, {}, guide);
    const internals = vehicle as unknown as {
      state: {
        time: number;
        position: { x: number; y: number; z: number };
        velocity: { x: number; y: number; z: number };
      };
      wallProgressIntent: { x: number; z: number } | null;
      wallRecoveryUntil: number;
    };
    const alongWallSpeedAfterStep = (recoveryUntil: number): number => {
      vehicle.reset({ x: 0.955, y: 0.045, z: 0 }, Math.PI / 2);
      vehicle.setPlaying(true);
      internals.state.time = 0;
      internals.state.velocity = { x: 0, y: 0, z: 0 };
      internals.wallProgressIntent = { x: 0, z: 1 };
      internals.wallRecoveryUntil = recoveryUntil;
      vehicle.update(1 / 240);
      return Math.abs(internals.state.velocity.z);
    };

    const ordinary = alongWallSpeedAfterStep(0);
    const recovery = alongWallSpeedAfterStep(0.25);

    expect(ordinary, "ordinary wall assistance uses the baseline gain").toBeGreaterThan(0);
    expect(recovery, "real impacts restore along-wall speed faster").toBeGreaterThan(ordinary * 1.5);
  });

  it("keeps fixed-step lane progress together across the changer", () => {
    const progresses: number[] = [];
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      for (let step = 0; step < 24 * 60; step++) {
        vehicle.update(1 / 60);
      }
      progresses.push(vehicle.getState().distance);
    }
    const progressSpread = Math.max(...progresses) - Math.min(...progresses);
    expect(progressSpread, `lane progresses ${progresses.map((value) => value.toFixed(1)).join(", ")}`).toBeLessThan(8);
  }, 120000);

  it("keeps lane progress together when braking inside the changer", () => {
    const progresses: number[] = [];
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerRun = 0;
      let brakeFrames = 0;
      let braked = false;
      for (let step = 0; step < 90 * 60; step++) {
        if (!braked && vehicle.getState().uid === "mxfjivju-q9i9oqq0" && changerRun > 10) {
          vehicle.setBraking(true);
          brakeFrames = 30;
          braked = true;
        }
        if (brakeFrames > 0 && --brakeFrames === 0) vehicle.setBraking(false);
        vehicle.update(1 / 60);
        if (vehicle.getState().uid === "mxfjivju-q9i9oqq0") changerRun++;
      }
      progresses.push(vehicle.getState().distance);
    }
    const progressSpread = Math.max(...progresses) - Math.min(...progresses);
    expect(progressSpread, `lane progresses ${progresses.map((value) => value.toFixed(1)).join(", ")}`).toBeLessThan(8);
  }, 300000);

  it("never stalls for long on any module in a fixed-step lap", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let longestSlowRun = 0;
      let slowRun = 0;
      let slowUid: string | null = "";
      for (let step = 0; step < 24 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
          slowRun++;
          if (slowRun > longestSlowRun) {
            longestSlowRun = slowRun;
            slowUid = state.uid;
          }
        } else {
          slowRun = 0;
        }
      }
      expect(longestSlowRun, `lane ${lane} longest slow run near ${slowUid}`).toBeLessThan(180);
    }
  }, 120000);

  it("keeps progress stable under irregular frame timing", () => {
    const frameDeltas = [1 / 60, 1 / 30, 1 / 120, 1 / 45, 1 / 60, 1 / 90, 1 / 30, 1 / 60];
    for (let lane = 0; lane < 5; lane++) {
      const makeVehicle = () => {
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const pose = startPoseForLane(scene, lane, { startUid })!;
        const vehicle = new VehicleSimulation(scene, {}, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        return vehicle;
      };
      const steady = makeVehicle();
      const irregular = makeVehicle();
      for (let step = 0; step < 24 * 60; step++) steady.update(1 / 60);
      let clock = 0;
      let frame = 0;
      let longestSlowRun = 0;
      let slowRun = 0;
      while (clock < 24) {
        const delta = frameDeltas[frame % frameDeltas.length]!;
        irregular.update(delta);
        clock += delta;
        frame++;
        const state = irregular.getState();
        if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
          slowRun++;
          longestSlowRun = Math.max(longestSlowRun, slowRun);
        } else {
          slowRun = 0;
        }
      }
      const steadyDistance = steady.getState().distance;
      const irregularDistance = irregular.getState().distance;
      expect(Math.abs(irregularDistance - steadyDistance),
        `lane ${lane}: steady ${steadyDistance.toFixed(1)}m irregular ${irregularDistance.toFixed(1)}m`).toBeLessThan(3);
      expect(longestSlowRun, `lane ${lane} irregular timing never stalls`).toBeLessThan(180);
    }
  }, 120000);

  it("stays finite with every tuning slider pushed to its extreme", () => {
    const extremes = [
      { maxSpeed: 15, engineForce: 8, wheelGrip: 20, lateralGripMu: 2, wallAssist: 4, wallFriction: 0.1, brakeForce: 4 },
      { maxSpeed: 1, engineForce: 0.1, wheelGrip: 1, lateralGripMu: 0.2, wallAssist: 0, wallFriction: 0, brakeForce: 0.2 },
    ];
    for (const params of extremes) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, 4);
      const pose = startPoseForLane(scene, 4, { startUid })!;
      const vehicle = new VehicleSimulation(scene, params, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      for (let step = 0; step < 12 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        for (const [field, value] of Object.entries(state)) {
          if (typeof value === "number") {
            expect(Number.isFinite(value), `${field} stays finite at ${JSON.stringify(params)}`).toBe(true);
          }
        }
        expect(Math.hypot(state.velocity.x, state.velocity.z)).toBeLessThan(100);
      }
      expect(vehicle.getState().distance, `makes progress at ${JSON.stringify(params)}`).toBeGreaterThan(0.1);
    }
  }, 120000);
});
