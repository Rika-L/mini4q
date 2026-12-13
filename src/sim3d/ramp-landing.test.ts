import type { KLVisualScene } from "../jiangmen/types";
import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function downhillScene(grade = 0.2): KLVisualScene {
  const faces = [] as KLVisualScene["faces"];
  for (let index = -10; index < 400; index++) {
    const x0 = index * 0.5;
    const x1 = x0 + 0.5;
    const y0 = Math.max(0, -x0) * grade;
    const y1 = Math.max(0, -x1) * grade;
    faces.push({
      type: "road", moduleId: `road-${index}`, laneIndex: 2, drivable: true, color: "#fff",
      points: [
        { x: x0 * 100, y: -50, z: y0 * 100 }, { x: x1 * 100, y: -50, z: y1 * 100 },
        { x: x1 * 100, y: 50, z: y1 * 100 }, { x: x0 * 100, y: 50, z: y0 * 100 },
      ],
    });
  }
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -2000, maxX: 2000, minY: -100, maxY: 100 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("downhill ramp landing", () => {
  it("settles onto flat road without launching or reversing", () => {
    const scene = downhillScene();
    const vehicle = new VehicleSimulation(scene, {}, CorridorGuide.build(scene));
    vehicle.reset({ x: -4, y: 0.845, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    let maxHeight = -Infinity;
    let maxAirborne = 0;
    let reverseFrames = 0;
    for (let step = 0; step < 15 * 60; step++) {
      const events = vehicle.update(1 / 60);
      const state = vehicle.getState();
      maxHeight = Math.max(maxHeight, state.position.y);
      if (!state.grounded) maxAirborne = Math.max(maxAirborne, state.airborneTime);
      const forwardSpeed = state.velocity.x * Math.sin(state.yaw) + state.velocity.z * Math.cos(state.yaw);
      if (forwardSpeed < -0.1) reverseFrames++;
      if (events.some((event) => event.type === "landing")) {
        expect(state.position.y).toBeLessThan(0.6);
      }
    }
    const state = vehicle.getState();
    expect(maxHeight, "does not launch above the ramp").toBeLessThan(0.9);
    expect(maxAirborne, "brief airborne gaps only").toBeLessThan(0.3);
    expect(reverseFrames, "no sustained reverse").toBeLessThan(30);
    expect(state.distance, "keeps moving").toBeGreaterThan(10);
  }, 60000);

  it("keeps a steep downhill crest within the surface-follow cap", () => {
    const scene = downhillScene(0.5);
    const vehicle = new VehicleSimulation(scene, {}, CorridorGuide.build(scene));
    vehicle.reset({ x: -3, y: 3.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    let maxVerticalSpeed = 0;
    let maxAirborne = 0;
    for (let step = 0; step < 15 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      maxVerticalSpeed = Math.max(maxVerticalSpeed, Math.abs(state.velocity.y));
      if (!state.grounded) maxAirborne = Math.max(maxAirborne, state.airborneTime);
    }
    const final = vehicle.getState();
    // A 50% downhill crest is a real jump: airborne gravity and a short fall
    // are expected. What must not happen is an unbounded launch or a car that
    // never rejoins the flat road.
    expect(maxVerticalSpeed, "no unbounded launch").toBeLessThan(8);
    expect(maxAirborne, "lands after the jump").toBeLessThan(1.5);
    expect(final.distance, "keeps moving").toBeGreaterThan(10);
  }, 60000);

  it("emits an airborne event when the car actually leaves the road", () => {
    const scene = downhillScene(0.5);
    const vehicle = new VehicleSimulation(scene, {}, CorridorGuide.build(scene));
    vehicle.reset({ x: -3, y: 3.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    const airborneEvents = [];
    let maxAirborne = 0;
    for (let step = 0; step < 15 * 60; step++) {
      const events = vehicle.update(1 / 60);
      airborneEvents.push(...events.filter((event) => event.type === "airborne"));
      maxAirborne = Math.max(maxAirborne, vehicle.getState().airborneTime);
    }
    expect(maxAirborne, "the ramp produces a real jump").toBeGreaterThan(0.08);
    expect(airborneEvents.length, "jump emits an airborne event").toBeGreaterThan(0);
    expect(airborneEvents[0]?.speed ?? 0).toBeGreaterThan(0);
  }, 60000);

  it("stays finite and recovers after a steep crest with minimal grip", () => {
    const scene = downhillScene(0.5);
    const vehicle = new VehicleSimulation(scene, { lateralGripMu: 0.1, wallFriction: 0.1, wallAssist: 0 }, CorridorGuide.build(scene));
    vehicle.reset({ x: -3, y: 3.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    let maxAirborne = 0;
    let maxSpeed = 0;
    let reverseFrames = 0;
    for (let step = 0; step < 15 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      for (const [field, value] of Object.entries({ ...state.position, ...state.velocity, speed: state.speed, yaw: state.yaw })) {
        expect(Number.isFinite(value), `${field} stays finite`).toBe(true);
      }
      const forwardSpeed = state.velocity.x * Math.sin(state.yaw) + state.velocity.z * Math.cos(state.yaw);
      if (forwardSpeed < -0.1) reverseFrames++;
      maxAirborne = Math.max(maxAirborne, state.grounded ? 0 : state.airborneTime);
      maxSpeed = Math.max(maxSpeed, Math.hypot(state.velocity.x, state.velocity.z));
    }
    const state = vehicle.getState();
    expect(maxAirborne, "lands after the jump").toBeLessThan(2);
    expect(maxSpeed, "speed stays bounded").toBeLessThan(20);
    expect(reverseFrames, "no sustained reverse").toBeLessThan(30);
    expect(state.distance, "keeps moving").toBeGreaterThan(10);
  }, 60000);
});
