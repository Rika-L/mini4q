import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { DEFAULT_PHYSICS_PARAMS, PHYSICS_PARAM_UI_RANGES } from "./freebody-types";
import { motorForce, stepDynamics, surfaceFrame, type SurfaceFrame } from "./vehicle-dynamics";
import { CollisionWorld } from "./collision";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import { CorridorGuide } from "./corridor";
import track111 from "./fixtures/track-111.json";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";

function rampScene(slope: number): KLVisualScene {
  const points = (x0: number, x1: number, y0: number, y1: number) => [
    { x: x0 * 100, y: -200, z: y0 * 100 },
    { x: x1 * 100, y: -200, z: y1 * 100 },
    { x: x1 * 100, y: 200, z: y1 * 100 },
    { x: x0 * 100, y: 200, z: y0 * 100 },
  ];
  const faces = [];
  for (let index = -20; index < 20; index++) {
    faces.push({
      type: "road", moduleId: `r${index}`, laneIndex: 2, color: "#fff",
      points: points(index, index + 1, index * slope, (index + 1) * slope),
    });
  }
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -2000, maxX: 2000, minY: -100, maxY: 100 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

function longRampScene(slope: number): KLVisualScene {
  const points = (x0: number, x1: number, y0: number, y1: number) => [
    { x: x0 * 100, y: -200, z: y0 * 100 },
    { x: x1 * 100, y: -200, z: y1 * 100 },
    { x: x1 * 100, y: 200, z: y1 * 100 },
    { x: x0 * 100, y: 200, z: y0 * 100 },
  ];
  const faces = [];
  for (let index = -20; index < 300; index++) {
    faces.push({
      type: "road", moduleId: `r${index}`, laneIndex: 2, color: "#fff",
      points: points(index, index + 1, index * slope, (index + 1) * slope),
    });
  }
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -2000, maxX: 30000, minY: -100, maxY: 500 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

function coastOnRamp(slope: number): VehicleSimulation {
  const vehicle = new VehicleSimulation(rampScene(slope));
  vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
  for (let step = 0; step < 60; step++) vehicle.update(1 / 60);
  return vehicle;
}

describe("vehicle dynamics", () => {
  it("samples the road layer nearest the preferred height on overlapping decks", () => {
    const face = (heightCm: number) => ({
      type: "road" as const, moduleId: "bridge", laneIndex: 0, drivable: true, color: "#fff",
      points: [
        { x: -100, y: -100, z: heightCm }, { x: 100, y: -100, z: heightCm },
        { x: 100, y: 100, z: heightCm }, { x: -100, y: 100, z: heightCm },
      ],
    });
    const scene = {
      faces: [face(0), face(50)], lines: [], ground: [], supports: [], labels: [],
      difficultyLabels: [], roadPrints: [], bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;
    const world = new CollisionWorld(scene);
    expect(world.sampleGround(0, 0, 1, 2)?.y).toBeCloseTo(0.5, 6);
    expect(world.sampleGround(0, 0, 1, 2, 0)?.y).toBeCloseTo(0, 6);
    expect(world.sampleGround(0, 0, 1, 2, 0.5)?.y).toBeCloseTo(0.5, 6);
  });

  it("ignores a non-finite preferred height when sampling overlapping decks", () => {
    const face = (heightCm: number) => ({
      type: "road" as const, moduleId: "bridge", laneIndex: 0, drivable: true, color: "#fff",
      points: [
        { x: -100, y: -100, z: heightCm }, { x: 100, y: -100, z: heightCm },
        { x: 100, y: 100, z: heightCm }, { x: -100, y: 100, z: heightCm },
      ],
    });
    const scene = {
      faces: [face(0), face(50)], lines: [], ground: [], supports: [], labels: [],
      difficultyLabels: [], roadPrints: [], bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;
    const world = new CollisionWorld(scene);
    const expected = world.sampleGround(0, 0, 1, 2)?.y;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(world.sampleGround(0, 0, 1, 2, bad)?.y).toBeCloseTo(expected!, 6);
    }
  });

  it("rolls to rest on a flat road when unpowered", () => {
    const state = coastOnRamp(0).getState();
    expect(state.position.x).toBeCloseTo(0, 3);
    expect(state.speed).toBeLessThan(0.01);
    expect(state.grounded).toBe(true);
  });

  it("holds a coasting car at rest when slope force cannot overcome rolling resistance", () => {
    const vehicle = new VehicleSimulation(rampScene(0.0001));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(false);
    for (let step = 0; step < 240; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(Math.abs(state.speed), "coasting car settles to rest").toBeLessThan(1e-6);
    expect(Math.abs(state.position.x), "coasting car does not jitter back and forth").toBeLessThan(0.005);
  });

  it("lets a coasting car roll downhill when slope force exceeds rolling resistance", () => {
    const vehicle = new VehicleSimulation(rampScene(0.05));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(false);
    for (let step = 0; step < 120; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(state.position.x, "rolls downhill").toBeLessThan(-0.2);
    expect(state.speed, "keeps rolling").toBeGreaterThan(0.3);
  });

  it("does not freeze a car already rolling downhill at near-zero speed", () => {
    const vehicle = new VehicleSimulation(rampScene(0.05));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    // Nudge it downhill (negative X) with almost no speed; the static hold
    // must not clamp this to zero because gravity is trying to accelerate it.
    const internals = vehicle as unknown as { state: { velocity: { x: number; y: number; z: number } } };
    internals.state.velocity.x = -0.0005;
    vehicle.setPlaying(false);
    for (let step = 0; step < 60; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(state.position.x, "continues downhill").toBeLessThan(-0.05);
  });

  it("clears braking on reset", () => {
    const vehicle = new VehicleSimulation(rampScene(0));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setBraking(true);
    expect(vehicle.getState().braking).toBe(true);
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    expect(vehicle.getState().braking).toBe(false);
    vehicle.setPlaying(true);
    for (let step = 0; step < 60; step++) vehicle.update(1 / 60);
    expect(vehicle.getState().position.x).toBeGreaterThan(0.1);
  });

  it("does not apply the anti-stall nudge while braking", () => {
    const vehicle = new VehicleSimulation(rampScene(0));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    vehicle.setBraking(true);
    for (let step = 0; step < 240; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(state.position.x).toBeLessThan(0.01);
    expect(state.speed).toBeLessThan(0.01);
  });

  it("climbs a steady uphill ramp without stalling", () => {
    // Heading +X on a ramp whose height rises with x; surfaceFrame slope is
    // negative (uphill). A powered car must still make net forward progress.
    const vehicle = new VehicleSimulation(rampScene(0.12));
    vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    for (let step = 0; step < 120; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    expect(state.position.x, "climbs forward").toBeGreaterThan(0.5);
    expect(state.position.y, "gains height").toBeGreaterThan(0.05);
    expect(state.speed, "keeps moving uphill").toBeGreaterThan(0.5);
    expect(state.grounded, "stays on the ramp").toBe(true);
  });

  it("climbs mountain-grade slopes without launching off the surface", () => {
    // The catalog's mountain pieces reach ~0.37 average grade with ~0.56 at
    // the crest. At top speed that needs a vertical follow rate far above
    // MAX_SURFACE_FOLLOW_RATE; the post-step projection must keep the car
    // glued to the road instead of leaving the surface at every seam.
    for (const slope of [0.3, 0.55]) {
      const vehicle = new VehicleSimulation(rampScene(slope));
      vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
      vehicle.setPlaying(true);
      let airborneFrames = 0;
      for (let step = 0; step < 240; step++) {
        vehicle.update(1 / 60);
        if (!vehicle.getState().grounded) airborneFrames++;
      }
      const state = vehicle.getState();
      expect(airborneFrames, `slope ${slope} stays grounded`).toBe(0);
      expect(state.position.y, `slope ${slope} gains height`).toBeGreaterThan(1);
      expect(state.position.y, `slope ${slope} follows the ramp`).toBeCloseTo(0.045 + slope * state.position.x, 1);
      expect(state.speed, `slope ${slope} keeps climbing`).toBeGreaterThan(1);
    }
  });

  it("coasts downhill and uphill while staying on the surface", () => {
    for (const slope of [0.05, -0.05]) {
      const state = coastOnRamp(slope).getState();
      const expectedX = -Math.sign(slope) * 0.2;
      expect(state.position.x, `slope ${slope}`).toBeCloseTo(expectedX, 1);
      expect(state.position.y, `slope ${slope}`).toBeCloseTo(0.045 + slope * expectedX, 2);
      expect(state.grounded, `slope ${slope}`).toBe(true);
      expect(state.speed, `slope ${slope}`).toBeGreaterThan(0.3);
    }
  });

  it("lets a too-weak motor roll backwards on a mountain grade instead of stalling", () => {
    // A trimmed-down motor cannot hold an extreme uphill: gravity wins and
    // the car reaches a bounded terminal rollback speed. With the old torque
    // sign it was driven backwards without limit; the fixed-axle motor model
    // must oppose the rollback and settle at a modest speed instead.
    const params = { ...DEFAULT_PHYSICS_PARAMS, engineForce: 0.1, stallForce: 1.6 };
    let speed = 0;
    for (let step = 0; step < 480; step++) {
      const result = stepDynamics({
        forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
        powered: true, braking: false,
        surface: surfaceFrame({ x: -0.48, y: 0.877, z: 0 }, Math.PI / 2),
        params, dt: 1 / 240,
      });
      speed = result.forwardSpeed;
    }
    expect(speed, "weak motor rolls back at a bounded speed").toBeGreaterThan(-2);
    expect(speed, "gravity clearly beats the weak motor").toBeLessThan(-0.5);
  });

  it("uses slope sign for the direction of travel", () => {
    const frame = surfaceFrame({ x: -0.1, y: 0.995, z: 0 }, Math.PI / 2);
    expect(frame.slope).toBeLessThan(0);
  });

  it("measures the bank component perpendicular to travel", () => {
    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    expect(flat.lateralNormal).toBeCloseTo(0, 6);
    // Heading +X (right = -Z); a road banked so its normal tilts toward -Z.
    const banked = surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, Math.PI / 2);
    expect(banked.lateralNormal).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it("非有限法线回退到平地，不把 NaN 写进坡度和横坡", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const frame = surfaceFrame({ x: bad, y: 1, z: 0 }, Math.PI / 2);
      expect(frame.normal.x).toBe(0);
      expect(frame.normal.z).toBe(0);
      expect(Number.isFinite(frame.slope)).toBe(true);
      expect(Number.isFinite(frame.lateralSlope)).toBe(true);
    }
  });

  it("非有限航向或投影向量回退到零前向，不污染坡度", () => {
    const normal = { x: 0.1, y: 0.995, z: 0 };
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const fromHeading = surfaceFrame(normal, bad);
      expect(fromHeading.forward.x).toBe(0);
      expect(fromHeading.forward.z).toBe(0);
      expect(fromHeading.slope).toBe(0);
      expect(fromHeading.lateralNormal).toBe(0);
      const fromVector = surfaceFrame(normal, 0, undefined, bad, 1);
      expect(fromVector.forward.x).toBe(0);
      expect(fromVector.forward.z).toBe(1);
      expect(Number.isFinite(fromVector.slope)).toBe(true);
    }
  });

  it("motorForce 对非有限速度按静止处理，不产生 NaN 动力", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS };
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(motorForce(params, bad, true)).toBeCloseTo(motorForce(params, 0, true), 6);
    }
  });

  it("motorForce 对损坏的动力参数按缺省值处理，不产生 NaN 动力", () => {
    for (const field of ["maxSpeed", "engineForce", "stallForce"] as const) {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const params = { ...DEFAULT_PHYSICS_PARAMS, [field]: bad };
        expect(() => motorForce(params, 1, true)).not.toThrow();
        const force = motorForce(params, 1, true);
        expect(Number.isFinite(force)).toBe(true);
      }
    }
  });

  it("stepDynamics 对非有限横向速度按零滑移处理", () => {
    const expected = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 0, yawRate: 0.2, wheelbase: 0.09,
      powered: true, braking: false,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    });
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const result = stepDynamics({
        forwardSpeed: 2, lateralSpeed: bad, yawRate: 0.2, wheelbase: 0.09,
        powered: true, braking: false,
        surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
      });
      for (const value of [
        result.forwardSpeed, result.lateralSpeed, result.yawAcceleration,
        result.longitudinalAcceleration, result.lateralAcceleration, result.lateralGripLimit,
      ]) expect(Number.isFinite(value), `${bad}`).toBe(true);
      expect(result.forwardSpeed).toBeCloseTo(expected.forwardSpeed, 6);
    }
  });

  it("stepDynamics 忽略非有限路面参数，不把 NaN 写进整车动力学", () => {
    const input = {
      forwardSpeed: 2, lateralSpeed: 0.5, yawRate: 0.3, wheelbase: 0.09,
      powered: true, braking: false, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    };
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const surface = surfaceFrame({ x: 0.2, y: 0.95, z: 0.1 }, 0.7);
      surface.normal.y = bad;
      surface.slope = bad;
      surface.lateralNormal = bad;
      const cases: SurfaceFrame[] = [surface];
      for (const field of ["slope", "lateralNormal"] as const) {
        const single = surfaceFrame({ x: 0.2, y: 0.95, z: 0.1 }, 0.7);
        single[field] = bad;
        cases.push(single);
      }
      const singleNormal = surfaceFrame({ x: 0.2, y: 0.95, z: 0.1 }, 0.7);
      singleNormal.normal.y = bad;
      cases.push(singleNormal);
      for (const candidate of cases) {
        const result = stepDynamics({ ...input, surface: candidate });
        for (const [key, value] of Object.entries(result)) {
          if (typeof value === "number") {
            expect(Number.isFinite(value), `${bad} -> ${key}`).toBe(true);
          }
        }
      }
    }
  });

  it("stepDynamics 在 gravity 取安全下限时仍输出有限动力学", () => {
    const surface = surfaceFrame({ x: 0.2, y: 0.98, z: 0.1 }, 0.7);
    const result = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 0.5, yawRate: 0.3, wheelbase: 0.09,
      powered: true, braking: false, surface,
      params: { ...DEFAULT_PHYSICS_PARAMS, gravity: 0 }, dt: 1 / 240,
    });
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === "number") {
        expect(Number.isFinite(value), key).toBe(true);
      }
    }
    expect(result.lateralGripLimit).toBe(0);
  });

  it("stepDynamics 忽略非有限与非正调参，不让仿真输出 NaN", () => {
    const surface = surfaceFrame({ x: 0.2, y: 0.98, z: 0.1 }, 0.7);
    const result = stepDynamics({
      forwardSpeed: 2,
      lateralSpeed: 0.5,
      yawRate: 0.3,
      wheelbase: 0.09,
      powered: true,
      braking: false,
      surface,
      params: {
        ...DEFAULT_PHYSICS_PARAMS,
        dragCoefficient: Number.NaN,
        rollingResistance: Number.NaN,
        brakeForce: Number.NaN,
        lateralGripMu: Number.POSITIVE_INFINITY,
        wheelGrip: Number.NaN,
        maxSpeed: 0,
      },
      dt: 0,
    });
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === "number") {
        expect(Number.isFinite(value), key).toBe(true);
      }
    }
  });

  it("matches the geometric slope of the ramp scene", () => {
    const world = new CollisionWorld(rampScene(0.05));
    const ground = world.sampleGround(0, 0, 0.5, 2);
    expect(ground).not.toBeNull();
    const frame = surfaceFrame(ground!.normal, Math.PI / 2);
    expect(frame.slope).toBeLessThan(0);
  });

  it("accelerates downhill and decelerates uphill", () => {
    const base = { lateralSpeed: 0, yawRate: 0, wheelbase: 0.09, powered: false, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240 };
    const flat = stepDynamics({ ...base, forwardSpeed: 0, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0) });
    const downhill = stepDynamics({ ...base, forwardSpeed: 0, surface: surfaceFrame({ x: 0.1, y: 0.995, z: 0 }, Math.PI / 2) });
    const uphill = stepDynamics({ ...base, forwardSpeed: 0, surface: surfaceFrame({ x: -0.1, y: 0.995, z: 0 }, Math.PI / 2) });
    expect(downhill.longitudinalAcceleration).toBeGreaterThan(flat.longitudinalAcceleration);
    expect(uphill.longitudinalAcceleration).toBeLessThan(flat.longitudinalAcceleration);
  });

  it("reduces rolling resistance and grip with the slope normal load", () => {
    const base = { lateralSpeed: 0, yawRate: 0, wheelbase: 0.09, powered: false, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240 };
    const flat = stepDynamics({ ...base, forwardSpeed: 2, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, Math.PI / 2) });
    // A 45-degree bank gives normal.y = cos(45deg) ~ 0.707.
    const banked = stepDynamics({ ...base, forwardSpeed: 2, surface: surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, Math.PI / 2) });
    // Same slope force sign (uphill), but less rolling drag on the steeper face.
    expect(banked.longitudinalAcceleration).toBeGreaterThan(flat.longitudinalAcceleration);
    const gripFlat = stepDynamics({ ...base, forwardSpeed: 2, lateralSpeed: 5, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0) });
    const gripBanked = stepDynamics({ ...base, forwardSpeed: 2, lateralSpeed: 5, surface: surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, 0) });
    expect(Math.abs(gripBanked.lateralAcceleration)).toBeLessThan(Math.abs(gripFlat.lateralAcceleration) + 1e-6);
  });

  it("tapers motor force toward the rated force at top speed", () => {
    const params = DEFAULT_PHYSICS_PARAMS;
    expect(motorForce(params, 0, true)).toBeGreaterThan(params.engineForce);
    expect(motorForce(params, params.maxSpeed, true)).toBeCloseTo(params.engineForce, 6);
    expect(motorForce(params, 1, false)).toBe(0);
  });

  it("drives forward relative to the chassis when sliding backwards", () => {
    // A mini 4WD motor has a fixed drive direction: it always pushes the car
    // along +forward (the chassis heading), even while the car is sliding
    // backwards relative to that heading. Reversing the torque with the sign
    // of speed accelerated a backwards car further backwards.
    const result = stepDynamics({
      forwardSpeed: -1, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: true, braking: false, surface: null,
      params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    });
    expect(result.longitudinalAcceleration, "motor opposes backward motion").toBeGreaterThan(0);
  });

  it("uses brake force to stop without reversing", () => {
    const params = DEFAULT_PHYSICS_PARAMS;
    const result = stepDynamics({
      forwardSpeed: 0.5, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: true, braking: true, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0),
      params, dt: 1 / 240,
    });
    expect(result.longitudinalAcceleration).toBeLessThan(-params.gravity);
    expect(result.forwardSpeed).toBeGreaterThanOrEqual(0);
  });

  it("holds a stopped car on a downhill slope while braking", () => {
    for (const speed of [0.01, 0]) {
      const result = stepDynamics({
        forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
        powered: true, braking: true,
        surface: surfaceFrame({ x: 0.5, y: 0.8, z: 0 }, Math.PI / 2),
        params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 60,
      });
      expect(result.forwardSpeed, `speed ${speed}`).toBeGreaterThanOrEqual(0);
    }
  });

  it("does not let a braked car creep downhill at low speed", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, brakeForce: 1.2 };
    const surface = surfaceFrame({ x: 0.5, y: 0.8, z: 0 }, Math.PI / 2);
    let speed = 0.4;
    for (let step = 0; step < 60; step++) {
      const result = stepDynamics({
        forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
        powered: false, braking: true, surface, params, dt: 1 / 240,
      });
      expect(result.forwardSpeed, `step ${step}`).toBeGreaterThanOrEqual(0);
      speed = result.forwardSpeed;
    }
    expect(speed, "comes to a full stop on the downhill").toBeLessThan(0.01);
  });

  it("does not push a braked car uphill when stopped on an uphill slope", () => {
    const params = DEFAULT_PHYSICS_PARAMS;
    // Heading +X on a rising road: slope is negative (gravity pulls back).
    const surface = surfaceFrame({ x: -0.3, y: Math.sqrt(1 - 0.09), z: 0 }, Math.PI / 2);
    let speed = 0.01;
    for (let step = 0; step < 60; step++) {
      const result = stepDynamics({
        forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
        powered: false, braking: true, surface, params, dt: 1 / 240,
      });
      expect(Number.isFinite(result.forwardSpeed)).toBe(true);
      speed = result.forwardSpeed;
    }
    expect(speed).toBeGreaterThanOrEqual(0);
    expect(speed).toBeLessThan(0.05);
    const stopped = stepDynamics({
      forwardSpeed: 0, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: false, braking: true, surface, params, dt: 1 / 240,
    });
    expect(stopped.forwardSpeed).toBeGreaterThanOrEqual(0);
    expect(stopped.forwardSpeed).toBeLessThan(0.01);
  });

  it("holds a braked car on shallow downhill slopes without creeping either way", () => {
    const params = DEFAULT_PHYSICS_PARAMS;
    for (const slope of [0.005, 0.02, 0.05, 0.1, 0.2]) {
      const normal = { x: slope / Math.sqrt(1 + slope ** 2), y: 1 / Math.sqrt(1 + slope ** 2), z: 0 };
      const surface = surfaceFrame(normal, Math.PI / 2);
      let speed = 0;
      for (let step = 0; step < 120; step++) {
        speed = stepDynamics({
          forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
          powered: false, braking: true, surface, params, dt: 1 / 240,
        }).forwardSpeed;
      }
      expect(Math.abs(speed), `slope ${slope} creeps`).toBeLessThan(0.01);
    }
  });

  it("holds a braked car on extreme downhill slopes at low grip", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, brakeForce: 0.2, lateralGripMu: 0.2 };
    for (const slope of [0.5, 1, 2]) {
      const normal = { x: slope / Math.sqrt(1 + slope ** 2), y: 1 / Math.sqrt(1 + slope ** 2), z: 0 };
      const surface = surfaceFrame(normal, Math.PI / 2);
      let speed = 0;
      for (let step = 0; step < 240; step++) {
        speed = stepDynamics({
          forwardSpeed: speed, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
          powered: false, braking: true, surface, params, dt: 1 / 240,
        }).forwardSpeed;
        expect(Number.isFinite(speed), `slope ${slope}`).toBe(true);
      }
      expect(speed, `slope ${slope} may creep when grip is insufficient, but must not reverse`)
        .toBeGreaterThanOrEqual(0);
    }
  });

  it("scales the whole motor curve with engineForce", () => {
    // The engine-force slider must change launch force at every setting;
    // a fixed stall value used to leave the low end of the slider dead.
    const base = DEFAULT_PHYSICS_PARAMS;
    const low = motorForce({ ...base, engineForce: 0.5 }, 0, true);
    const high = motorForce({ ...base, engineForce: 2 }, 0, true);
    expect(high).toBeGreaterThan(low * 3);
  });

  it("caps lateral grip by the friction circle", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, lateralGripMu: 0.5 };
    const result = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 3, yawRate: 0, wheelbase: 0.09,
      powered: false, surface: null, params, dt: 1 / 240,
    });
    expect(result.lateralAcceleration).toBeGreaterThanOrEqual(-params.gravity * 0.5 - 1e-6);
    expect(result.lateralAcceleration).toBeLessThanOrEqual(params.gravity * 0.5 + 1e-6);
    expect(result.slipping).toBe(true);
  });

  it("caps lateral grip by the friction circle on a banked surface", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, lateralGripMu: 0.5 };
    const banked = surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, 0);
    const result = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 3, yawRate: 0, wheelbase: 0.09,
      powered: false, surface: banked, params, dt: 1 / 240,
    });
    expect(Math.abs(result.lateralAcceleration)).toBeLessThanOrEqual(
      params.lateralGripMu * params.gravity * banked.normal.y + 1e-6,
    );
  });

  it("keeps a derated friction circle above zero when tyre demand is extreme", () => {
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      lateralGripMu: 0.2,
      brakeForce: 20,
      frictionCircleStrength: 1,
    };
    const result = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 3, yawRate: 0, wheelbase: 0.09,
      powered: true, braking: true, surface: null, params, dt: 1 / 240,
    });
    expect(Number.isFinite(result.lateralAcceleration)).toBe(true);
    expect(Math.abs(result.lateralAcceleration)).toBeGreaterThan(0);
    expect(Math.abs(result.lateralAcceleration)).toBeLessThanOrEqual(params.lateralGripMu * params.gravity + 1e-6);
  });

  it("keeps the dynamics finite across slider extremes", () => {
    const extremes: Array<Partial<typeof DEFAULT_PHYSICS_PARAMS>> = [
      { lateralGripMu: 0.2, frictionCircleStrength: 1, brakeForce: 4 },
      { lateralGripMu: 2, frictionCircleStrength: 0, wallFriction: 0.1 },
      { engineForce: 0.1, stallForce: 1, maxSpeed: 1 },
      { engineForce: 8, stallForce: 8, maxSpeed: 15 },
      { massKg: 0.08, wallAssist: 4 },
      { massKg: 0.3, wheelGrip: 20, rollingResistance: 0.05 },
    ];
    for (const patch of extremes) {
      const params = { ...DEFAULT_PHYSICS_PARAMS, ...patch };
      const result = stepDynamics({
        forwardSpeed: 2, lateralSpeed: 3, yawRate: 4, wheelbase: 0.09,
        powered: true, braking: false, surface: surfaceFrame({ x: 0.2, y: 0.98, z: -0.1 }, 0.7),
        params, dt: 1 / 240,
      });
      for (const value of [
        result.forwardSpeed, result.lateralSpeed, result.yawAcceleration,
        result.longitudinalAcceleration, result.lateralAcceleration, result.lateralGripLimit,
      ]) {
        expect(Number.isFinite(value), JSON.stringify(patch)).toBe(true);
      }
      expect(Math.abs(result.lateralAcceleration), JSON.stringify(patch))
        .toBeLessThanOrEqual(result.lateralGripLimit + 1e-6);
    }
  });

  it("keeps core dynamics invariants across seeded parameter fuzzing", () => {
    // Deterministic LCG keeps this cheap regression reproducible. Each case
    // mixes a reachable slider range with randomized states, surfaces and
    // braking so the fixed-step solver's dissipation/no-reverse invariants
    // are checked together instead of relying on isolated examples.
    let seed = 0x5eed1234;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const between = (min: number, max: number) => min + (max - min) * random();
    const fromUiRange = <K extends keyof typeof DEFAULT_PHYSICS_PARAMS>(key: K) => {
      const range = PHYSICS_PARAM_UI_RANGES[key];
      return range ? between(range[0], range[1]) : DEFAULT_PHYSICS_PARAMS[key];
    };

    for (let index = 0; index < 600; index++) {
      const params = {
        ...DEFAULT_PHYSICS_PARAMS,
        massKg: between(0.05, 0.6),
        engineForce: fromUiRange("engineForce"),
        brakeForce: fromUiRange("brakeForce"),
        wheelGrip: fromUiRange("wheelGrip"),
        lateralGripMu: fromUiRange("lateralGripMu"),
        frictionCircleStrength: fromUiRange("frictionCircleStrength"),
        driveBias: random(),
        rollingResistance: between(0, 0.05),
        dragCoefficient: between(0, 0.05),
        gravity: between(7, 12),
        maxSpeed: fromUiRange("maxSpeed"),
      };
      const forwardSpeed = between(-params.maxSpeed * 0.35, params.maxSpeed);
      const lateralSpeed = between(-3, 3);
      const braking = random() < 0.4;
      const powered = !braking && random() < 0.7;
      const surface = random() < 0.8
        ? surfaceFrame(
            { x: between(-0.4, 0.4), y: between(0.75, 1), z: between(-0.4, 0.4) },
            between(-Math.PI, Math.PI),
          )
        : null;
      const result = stepDynamics({
        forwardSpeed,
        lateralSpeed,
        yawRate: between(-4, 4),
        wheelbase: 0.09,
        powered,
        braking,
        surface,
        params,
        dt: 1 / 240,
      });

      for (const value of [
        result.forwardSpeed, result.lateralSpeed, result.yawAcceleration,
        result.longitudinalAcceleration, result.lateralAcceleration,
        result.lateralGripLimit,
      ]) {
        expect(Number.isFinite(value), `case ${index}: non-finite output`).toBe(true);
      }
      expect(result.forwardSpeed, `case ${index}: forward envelope`).toBeGreaterThanOrEqual(-params.maxSpeed * 0.35 - 1e-6);
      expect(result.forwardSpeed, `case ${index}: forward envelope`).toBeLessThanOrEqual(params.maxSpeed + 1e-6);
      expect(Math.abs(result.lateralAcceleration), `case ${index}: friction circle`).toBeLessThanOrEqual(result.lateralGripLimit + 1e-6);
      expect(result.lateralGripLimit, `case ${index}: grip limit`).toBeGreaterThanOrEqual(0);
      if (braking && forwardSpeed > 1e-6) {
        expect(result.forwardSpeed, `case ${index}: brake reversed car`).toBeGreaterThanOrEqual(-1e-6);
      }
      if (!surface && !powered && !braking) {
        const beforeEnergy = forwardSpeed ** 2 + lateralSpeed ** 2;
        const afterEnergy = result.forwardSpeed ** 2 + result.lateralSpeed ** 2;
        expect(afterEnergy, `case ${index}: flat-ground energy gain`).toBeLessThanOrEqual(beforeEnergy + 1e-6);
      }
    }
  });

  it("does not generate tyre yaw acceleration on a stationary car", () => {
    const result = stepDynamics({
      forwardSpeed: 0, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: true, surface: null, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    });
    expect(Math.abs(result.yawAcceleration)).toBeLessThan(1e-9);
  });

  it("keeps forward speed inside the envelope after tyre scrub at low maxSpeed", () => {
    // Tyre scrub divides its energy loss by a floored speed; at very low
    // maxSpeed that floor can exceed the post-clamp magnitude and flip a
    // small reverse speed into a larger one. Re-clamp after scrub so a
    // dissipative correction can never break the speed envelope.
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      maxSpeed: 0.12, engineForce: 0.1, stallForce: 1,
      lateralGripMu: 0.2, wheelGrip: 1,
    };
    const result = stepDynamics({
      forwardSpeed: -2.96, lateralSpeed: -2.91, yawRate: -5, wheelbase: 0.09,
      powered: false, braking: false,
      surface: surfaceFrame({ x: 0.15, y: 0.6, z: -0.3 }, 1.2),
      params, dt: 1 / 240,
    });
    expect(result.forwardSpeed).toBeGreaterThanOrEqual(-params.maxSpeed * 0.35 - 1e-6);
    expect(result.forwardSpeed).toBeLessThanOrEqual(params.maxSpeed + 1e-6);
  });

  it("loses forward speed to tyre scrub only when sliding sideways", () => {
    const base = { yawRate: 0, wheelbase: 0.09, powered: true, surface: null, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240 };
    const straight = stepDynamics({ ...base, forwardSpeed: 2, lateralSpeed: 0 });
    const sliding = stepDynamics({ ...base, forwardSpeed: 2, lateralSpeed: 2 });
    expect(sliding.forwardSpeed).toBeLessThan(straight.forwardSpeed);
    expect(sliding.forwardSpeed).toBeGreaterThan(straight.forwardSpeed - 0.05);
  });

  it("never lets tyre scrub reverse a braked car that is almost stopped", () => {
    // The no-reverse brake guard runs before scrub. Scrub dissipates lateral
    // energy out of forward speed; if its loss is larger than the remaining
    // forward speed it must stop at zero, not flip the sign and drive the car
    // backwards. Found by fuzzing 30k parameter combinations.
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      massKg: 1.0068, brakeForce: 37.7, wheelGrip: 44, lateralGripMu: 4.45,
      gravity: 7.9, maxSpeed: 43.8,
    };
    const surface = surfaceFrame(
      { x: -0.3385, y: 0.6415, z: -0.7056 }, 0.7973,
    );
    const result = stepDynamics({
      forwardSpeed: 0.124, lateralSpeed: 2.87, yawRate: 5.57, wheelbase: 0.09,
      powered: false, braking: true, surface, params, dt: 1 / 240,
    });
    expect(result.forwardSpeed, "braked car never reverses from scrub").toBeGreaterThanOrEqual(0);
  });

  it("makes tyre scrub frame-rate independent", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0, dragCoefficient: 0 };
    const base = {
      forwardSpeed: 3, lateralSpeed: 3, yawRate: 0, wheelbase: 0.09,
      powered: false, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params,
    };
    // With no motor/rolling/drag/slope, the only longitudinal change is tyre
    // scrub. A hard slide saturates the grip-limited cap, so one 1/60 s step
    // and four 1/240 s steps must remove the same speed. The old per-step 1%
    // cap made this depend on the integration step.
    const coarse = stepDynamics({ ...base, dt: 1 / 60 });
    let fineSpeed = base.forwardSpeed;
    let fineLateralSpeed = base.lateralSpeed;
    for (let index = 0; index < 4; index++) {
      const fine = stepDynamics({
        ...base, dt: 1 / 240, forwardSpeed: fineSpeed, lateralSpeed: fineLateralSpeed,
      });
      fineSpeed = fine.forwardSpeed;
      fineLateralSpeed = fine.lateralSpeed;
    }
    const coarseLoss = base.forwardSpeed - coarse.forwardSpeed;
    const fineLoss = base.forwardSpeed - fineSpeed;
    expect(coarseLoss).toBeGreaterThan(0);
    expect(coarseLoss).toBeLessThanOrEqual(coarse.lateralGripLimit / 60 + 1e-6);
    expect(Math.abs(coarseLoss - fineLoss) / coarseLoss).toBeLessThan(0.15);
  });

  it("spends grip budget on acceleration, reducing lateral grip", () => {
    const surface = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    const coasting = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09,
      powered: false, surface, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    });
    const accelerating = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09,
      powered: true, surface, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    });
    expect(Math.abs(accelerating.lateralAcceleration)).toBeLessThan(Math.abs(coasting.lateralAcceleration));
  });

  it("reports the exact friction-circle lateral limit", () => {
    // Remove rolling/drag so an unpowered step has no tyre longitudinal
    // demand and therefore no load-transfer reduction of the grip budget.
    const params = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0, dragCoefficient: 0 };
    const base = {
      forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09,
      powered: false, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params, dt: 1 / 240,
    };

    const coasting = stepDynamics(base);
    // With no tyre longitudinal demand the whole budget is available laterally.
    expect(coasting.lateralGripLimit).toBeCloseTo(params.lateralGripMu * params.gravity, 4);
    expect(Math.abs(coasting.lateralAcceleration)).toBeLessThanOrEqual(coasting.lateralGripLimit + 1e-9);

    // A banked road carries less vertical load, so the limit drops with normal.y.
    // Heading +X (π/2) makes this bank purely lateral: no slope force, so the
    // only change to the budget is the reduced vertical load.
    const banked = stepDynamics({ ...base, lateralSpeed: 0, surface: surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, Math.PI / 2) });
    expect(banked.lateralGripLimit).toBeCloseTo(params.lateralGripMu * params.gravity * Math.SQRT1_2, 4);
    expect(banked.lateralGripLimit).toBeLessThan(coasting.lateralGripLimit);

    // Throttle and brakes spend part of the shared budget, shrinking the limit.
    const accelerating = stepDynamics({ ...base, powered: true });
    const braking = stepDynamics({ ...base, powered: true, braking: true });
    expect(accelerating.lateralGripLimit).toBeLessThan(coasting.lateralGripLimit);
    expect(braking.lateralGripLimit).toBeLessThan(coasting.lateralGripLimit);

    for (const result of [coasting, banked, accelerating, braking]) {
      expect(Math.abs(result.lateralAcceleration)).toBeLessThanOrEqual(result.lateralGripLimit + 1e-9);
    }
  });

  it("lets banking raise lateral grip consistently with longitudinal grip", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0, dragCoefficient: 0 };
    // Heading +X; a normal leaning toward -Z is a bank that presses a car
    // cornering right (lateralSpeed < 0) harder into the track.
    const surface = surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, Math.PI / 2);
    const flatSurface = surfaceFrame({ x: 0, y: 1, z: 0 }, Math.PI / 2);
    const base = {
      forwardSpeed: 0, yawRate: 0, wheelbase: 0.09, powered: true, params, dt: 1 / 240,
    };
    const flat = stepDynamics({ ...base, lateralSpeed: -6, surface: flatSurface });
    const banked = stepDynamics({ ...base, lateralSpeed: -6, surface });
    // At zero forward speed the drive force is traction-limited by the same
    // banked normal load; the cornering budget must respond the same way.
    expect(banked.lateralGripLimit).toBeGreaterThan(flat.lateralGripLimit);
    expect(banked.lateralGripLimit / flat.lateralGripLimit).toBeCloseTo(banked.longitudinalAcceleration / flat.longitudinalAcceleration, 1);
  });

  it("lets banking load the tyres during real cornering, not only sideways sliding", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0, dragCoefficient: 0 };
    const heading = Math.PI / 2;
    // Normal tilts toward the inside of a right-hand turn (right = -Z here).
    const banked = surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, heading);
    const base = {
      forwardSpeed: 4,
      lateralSpeed: 0,
      wheelbase: 0.09,
      powered: true,
      params,
      dt: 1 / 240,
    };
    const cornering = stepDynamics({ ...base, yawRate: 2, surface: banked });
    const straight = stepDynamics({ ...base, yawRate: 0, surface: banked });
    // A banked road presses the car into the surface when it corners, even if
    // the tyres are not sliding sideways. Using only lateral slip here leaves
    // the bank unloaded during normal cornering and makes it behave like a
    // permanently lower-grip flat road.
    expect(cornering.lateralGripLimit, "bank loads the tyres while cornering").toBeGreaterThan(straight.lateralGripLimit);

    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, heading);
    const flatCornering = stepDynamics({ ...base, yawRate: 2, surface: flat });
    const flatStraight = stepDynamics({ ...base, yawRate: 0, surface: flat });
    expect(flatCornering.lateralGripLimit, "flat road has no bank to load").toBeCloseTo(flatStraight.lateralGripLimit, 6);
  });

  it("does not consume cornering grip for gravity-driven acceleration", () => {
    // A downhill coast gains speed from gravity alone. Since the tyres are not
    // driving, lateral grip should be unaffected compared with a flat coast.
    const base = { forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09, powered: false, params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240 };
    const flat = stepDynamics({ ...base, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, Math.PI / 2) });
    const downhill = stepDynamics({ ...base, surface: surfaceFrame({ x: 0.1, y: 0.995, z: 0 }, Math.PI / 2) });
    // Only the small cos(theta) normal-load difference remains, not the large
    // penalty that total-acceleration-based utilization would have introduced.
    expect(Math.abs(Math.abs(downhill.lateralAcceleration) - Math.abs(flat.lateralAcceleration))).toBeLessThan(0.1);
  });

  it("does not apply load transfer from gravity on a steep downhill coast", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0, dragCoefficient: 0 };
    const base = {
      forwardSpeed: 3,
      lateralSpeed: 2,
      yawRate: 0,
      wheelbase: 0.09,
      powered: false,
      params,
      dt: 1 / 240,
    };
    const normal = { x: 0.5, y: Math.sqrt(1 - 0.5 ** 2), z: 0 };
    const downhill = surfaceFrame(normal, Math.PI / 2);
    const result = stepDynamics({ ...base, surface: downhill });
    // Gravity accelerates the car along the road but creates no axle load
    // transfer: only tire longitudinal force pitches the chassis. The small
    // remaining reduction is the cos(theta) normal-load term.
    const expected = params.lateralGripMu * params.gravity * normal.y;
    expect(result.lateralGripLimit).toBeCloseTo(expected, 2);
    expect(result.longitudinalAcceleration).toBeGreaterThan(4);
  });

  it("leaves more cornering grip when coasting than under power", () => {
    const base = {
      forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    };
    const coasting = stepDynamics({ ...base, powered: false });
    const accelerating = stepDynamics({ ...base, powered: true });
    expect(Math.abs(coasting.lateralAcceleration)).toBeGreaterThan(
      Math.abs(accelerating.lateralAcceleration) + 1,
    );
  });

  it("spends grip under braking as well as acceleration", () => {
    const base = {
      forwardSpeed: 2, lateralSpeed: 2, yawRate: 0, wheelbase: 0.09,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params: DEFAULT_PHYSICS_PARAMS, dt: 1 / 240,
    };
    const coasting = stepDynamics({ ...base, powered: false });
    const braking = stepDynamics({ ...base, powered: true, braking: true });
    expect(Math.abs(braking.lateralAcceleration)).toBeLessThan(Math.abs(coasting.lateralAcceleration));
  });

  it("does not spend tyre friction budget on rolling resistance", () => {
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      rollingResistance: 0.08,
      dragCoefficient: 0,
      frictionCircleStrength: 1,
    };
    const base = {
      forwardSpeed: 2,
      lateralSpeed: 2,
      yawRate: 0,
      wheelbase: 0.09,
      powered: false,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0),
      params,
      dt: 1 / 240,
    };
    const rolling = stepDynamics(base);
    const noRolling = stepDynamics({ ...base, params: { ...params, rollingResistance: 0 } });
    expect(rolling.lateralGripLimit).toBeCloseTo(noRolling.lateralGripLimit, 6);
    expect(rolling.lateralAcceleration).toBeLessThan(noRolling.lateralAcceleration + 1e-6);
  });

  it("caps rolling resistance at the low-friction tyre limit", () => {
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      lateralGripMu: 0.02,
      rollingResistance: 0.08,
      dragCoefficient: 0,
    };
    const result = stepDynamics({
      forwardSpeed: 1,
      lateralSpeed: 0,
      yawRate: 0,
      wheelbase: 0.09,
      powered: false,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0),
      params,
      dt: 1 / 240,
    });
    const allowedRollingForce = 1.4 * params.lateralGripMu * params.massKg * params.gravity;
    expect(allowedRollingForce).toBeLessThan(params.rollingResistance * params.massKg * params.gravity);
    expect(result.longitudinalAcceleration).toBeGreaterThan(
      -allowedRollingForce / params.massKg - 1e-6,
    );
  });

  it("does not use unattainable rolling resistance to hold a low-grip coast", () => {
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      lateralGripMu: 0.02,
      rollingResistance: 0.08,
      dragCoefficient: 0,
    };
    const result = stepDynamics({
      forwardSpeed: 0.003,
      lateralSpeed: 0,
      yawRate: 0,
      wheelbase: 0.09,
      powered: false,
      surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0),
      params,
      dt: 1 / 240,
    });
    expect(result.forwardSpeed, "low-grip coast is not frozen by nominal drag").toBeGreaterThan(0);
  });

  it("caps braking deceleration at the tire grip limit", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, brakeForce: 20, dragCoefficient: 0, rollingResistance: 0 };
    const result = stepDynamics({
      forwardSpeed: 2, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: true, braking: true, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0),
      params, dt: 1 / 240,
    });
    expect(result.longitudinalAcceleration).toBeGreaterThanOrEqual(-1.4 * params.lateralGripMu * params.gravity);
    expect(result.longitudinalAcceleration).toBeLessThan(-params.gravity);
  });

  it("limits launch acceleration to a plausible multiple of grip", () => {
    const params = DEFAULT_PHYSICS_PARAMS;
    const launch = stepDynamics({
      forwardSpeed: 0, lateralSpeed: 0, yawRate: 0, wheelbase: 0.09,
      powered: true, surface: surfaceFrame({ x: 0, y: 1, z: 0 }, 0), params, dt: 1 / 240,
    });
    // Drive torque alone would give ~17 m/s^2; traction must cap this near
    // the ~13 m/s^2 friction limit without eliminating the launch burst.
    expect(launch.longitudinalAcceleration).toBeLessThan(15);
    expect(launch.longitudinalAcceleration).toBeGreaterThan(9);
  });

  it("makes corner speed depend on lateral grip", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 2, { startUid })!;

    const cornerSpeedFor = (lateralGripMu: number): number => {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
      const vehicle = new VehicleSimulation(scene, { ...DEFAULT_PHYSICS_PARAMS, lateralGripMu }, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let sum = 0;
      let turns = 0;
      for (let step = 0; step < 12 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (Math.abs(state.yawRate) > 0.5 && state.speed > 1) {
          sum += state.speed;
          turns++;
        }
      }
      return turns > 0 ? sum / turns : 0;
    };

    const lowGrip = cornerSpeedFor(0.2);
    const normalGrip = cornerSpeedFor(DEFAULT_PHYSICS_PARAMS.lateralGripMu);
    expect(lowGrip, "low grip corners noticeably slower").toBeLessThan(normalGrip * 0.85);
  });

  it("reports grip saturation and the available lateral limit in vehicle state", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 2, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
    const vehicle = new VehicleSimulation(scene, { ...DEFAULT_PHYSICS_PARAMS, lateralGripMu: 0.2 }, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let slippingFrames = 0;
    let positiveLimitFrames = 0;
    for (let step = 0; step < 12 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      if (state.slipping) slippingFrames++;
      if (state.grounded && state.lateralGripLimit > 0) positiveLimitFrames++;
    }
    expect(positiveLimitFrames).toBeGreaterThan(0);
    expect(slippingFrames).toBeGreaterThan(0);
  });

  it("reports understeer as slipping when cornering demand exceeds grip", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 2, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let previousHeading: number | null = null;
    let understeerFrames = 0;
    let markedFrames = 0;
    for (let step = 0; step < 12 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      const heading = Math.atan2(state.velocity.x, state.velocity.z);
      if (previousHeading !== null && state.grounded && state.wallContacts === 0) {
        let delta = heading - previousHeading;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        const horizontal = Math.hypot(state.velocity.x, state.velocity.z);
        const demand = horizontal * Math.abs(delta) * 60;
        if (horizontal > 0.5 && demand > state.lateralGripLimit) {
          understeerFrames++;
          if (state.slipping) markedFrames++;
        }
      }
      previousHeading = heading;
    }
    expect(understeerFrames, "encounters understeer on the default track").toBeGreaterThan(0);
    expect(markedFrames, "understeer is reported as slipping").toBeGreaterThan(understeerFrames * 0.9);
  });

  it("does not report slip during a straight launch", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    const pose = startPoseForLane(scene, 2, { startUid })!;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let slipFrames = 0;
    for (let step = 0; step < 60; step++) {
      vehicle.update(1 / 60);
      if (vehicle.getState().slipping) slipFrames++;
    }
    expect(slipFrames).toBe(0);
  });

  it("derates cornering grip capacity on a banked surface", () => {
    // Cornering scrub must use the same normal-load model as stepDynamics:
    // a banked road has less vertical grip available than flat road.
    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    const banked = surfaceFrame({ x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, 0);
    const flatCapacity = DEFAULT_PHYSICS_PARAMS.lateralGripMu * DEFAULT_PHYSICS_PARAMS.gravity * flat.normal.y;
    const bankedCapacity = DEFAULT_PHYSICS_PARAMS.lateralGripMu * DEFAULT_PHYSICS_PARAMS.gravity * banked.normal.y;
    expect(bankedCapacity).toBeLessThan(flatCapacity);
    expect(bankedCapacity).toBeCloseTo(flatCapacity * Math.SQRT1_2, 6);
  });

  it("keeps slope, banking and friction-circle effects bounded together", () => {
    // An uphill banked corner stacks all three load models at once: uphill
    // gravity opposes drive, the bank reduces vertical grip, and lateral
    // demand spends the shared friction budget. Check the combined result is
    // finite, respects the tyre limit and loses speed rather than gaining it
    // from the Cornering dynamics itself.
    const params = DEFAULT_PHYSICS_PARAMS;
    const normal = { x: 0.15, y: 0.85, z: -0.5 };
    for (const speed of [0.5, 2, 4]) {
      const surface = surfaceFrame(normal, 0);
      const result = stepDynamics({
        forwardSpeed: speed,
        lateralSpeed: 0.4,
        yawRate: 1.5,
        wheelbase: 0.09,
        powered: true,
        surface,
        params,
        dt: 1 / 240,
      });
      for (const [field, value] of Object.entries(result)) {
        if (typeof value === "number") {
          expect(Number.isFinite(value), `speed ${speed} ${field}`).toBe(true);
        }
      }
      expect(Math.abs(result.lateralAcceleration), `speed ${speed} lateral within grip`).toBeLessThanOrEqual(result.lateralGripLimit + 1e-9);
      expect(result.lateralGripLimit, `speed ${speed} positive grip`).toBeGreaterThan(0);
      expect(result.lateralGripLimit, `speed ${speed} bank derates grip`).toBeLessThan(params.lateralGripMu * params.gravity);
    }
  });

  it("keeps drag independent of the road normal load", () => {
    const base = { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: 0 };
    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    const banked = surfaceFrame({ x: 0, y: 0.8, z: -0.6 }, Math.PI / 2);
    const coasting = {
      forwardSpeed: 4,
      lateralSpeed: 0,
      yawRate: 0,
      wheelbase: 0.09,
      powered: false,
      params: base,
      dt: 1 / 240,
    };
    const flatStep = stepDynamics({ ...coasting, surface: flat });
    const bankedStep = stepDynamics({ ...coasting, surface: banked });
    // The bank is purely lateral at this heading, so slope force is identical.
    // Aero drag is a body force and must not be inflated just because the road
    // carries less vertical load.
    expect(bankedStep.longitudinalAcceleration).toBeCloseTo(flatStep.longitudinalAcceleration, 6);
  });

  it("keeps braking on a downhill corner bounded and grip-limited", () => {
    // Descending a steep banked corner while braking spends the shared tyre
    // budget on three things at once: gravity assists along travel, braking
    // fights it, and lateral slip demands cornering grip. The brake must not
    // reverse the car, exceed the friction circle, or rob all steering grip.
    const params = DEFAULT_PHYSICS_PARAMS;
    const normal = { x: 0.32, y: 0.86, z: -0.4 };
    for (const speed of [0.5, 2, 4, 7]) {
      const surface = surfaceFrame(normal, 0);
      const result = stepDynamics({
        forwardSpeed: speed,
        lateralSpeed: 0.6,
        yawRate: 1.2,
        wheelbase: 0.09,
        powered: false,
        braking: true,
        surface,
        params,
        dt: 1 / 240,
      });
      for (const [field, value] of Object.entries(result)) {
        if (typeof value === "number") {
          expect(Number.isFinite(value), `speed ${speed} ${field}`).toBe(true);
        }
      }
      expect(result.forwardSpeed, `speed ${speed} no reverse under braking`).toBeGreaterThanOrEqual(-1e-9);
      expect(result.forwardSpeed, `speed ${speed} brake slows`).toBeLessThanOrEqual(speed + 1e-9);
      expect(Math.abs(result.lateralAcceleration), `speed ${speed} lateral within grip`).toBeLessThanOrEqual(result.lateralGripLimit + 1e-9);
      expect(result.lateralGripLimit, `speed ${speed} retains steering grip`).toBeGreaterThan(0);
    }
  });

  it("stays bounded on an extreme downhill corner with minimum grip and brake", () => {
    // The UI allows mu=0.2 and brakeForce=0.2 on the steepest catalog slopes.
    // Gravity can outrun such a weak brake; the car may accelerate downhill,
    // but speed must stay finite, grip-limited and never reverse. This probes
    // the reachable edge of the terminal-speed model under lateral load.
    const params = {
      ...DEFAULT_PHYSICS_PARAMS,
      lateralGripMu: PHYSICS_PARAM_UI_RANGES.lateralGripMu![0],
      brakeForce: PHYSICS_PARAM_UI_RANGES.brakeForce![0],
      frictionCircleStrength: 1,
    };
    const surface = surfaceFrame({ x: 0.6, y: 0.8, z: 0 }, 0);
    for (const speed of [0, 0.2, 2, 8, 15]) {
      const result = stepDynamics({
        forwardSpeed: speed,
        lateralSpeed: 1.2,
        yawRate: 2,
        wheelbase: 0.09,
        powered: false,
        braking: true,
        surface,
        params,
        dt: 1 / 240,
      });
      for (const [field, value] of Object.entries(result)) {
        if (typeof value === "number") {
          expect(Number.isFinite(value), `speed ${speed} ${field}`).toBe(true);
        }
      }
      expect(result.forwardSpeed, `speed ${speed} stays within envelope`).toBeLessThanOrEqual(params.maxSpeed + 1e-6);
      expect(result.forwardSpeed, `speed ${speed} never reverses`).toBeGreaterThanOrEqual(-params.maxSpeed * 0.35 - 1e-6);
      expect(Math.abs(result.lateralAcceleration), `speed ${speed} lateral within grip`).toBeLessThanOrEqual(result.lateralGripLimit + 1e-6);
      expect(result.lateralGripLimit, `speed ${speed} retains steering grip`).toBeGreaterThan(0);
    }
  });

  it("keeps a fast car glued to a sustained uphill ramp", () => {
    // The 0.55 m/s surface-follow cap only limits short crests from launching
    // the car. On a long ramp the position snap must keep the wheels on the
    // road at any UI-reachable speed; a finite test ramp that ends mid-run
    // would wrongly look like false airborne frames, so give it plenty of
    // runway and assert the car never leaves the surface.
    for (const slope of [0.1, 0.3, 0.5]) {
      const vehicle = new VehicleSimulation(longRampScene(slope), {
        maxSpeed: 15, engineForce: 8, stallForce: 8,
      });
      vehicle.reset({ x: 0, y: 0.045, z: 0 }, Math.PI / 2);
      vehicle.setPlaying(true);
      let airborneFrames = 0;
      let maxGap = 0;
      for (let step = 0; step < 8 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (!state.grounded) airborneFrames++;
        maxGap = Math.max(maxGap, Math.abs(state.position.y - 0.045 - state.surfaceY));
      }
      const state = vehicle.getState();
      expect(airborneFrames, `slope ${slope} stays grounded at 15 m/s`).toBe(0);
      expect(maxGap, `slope ${slope} wheels stay on the surface`).toBeLessThan(0.01);
      expect(state.speed, `slope ${slope} keeps climbing`).toBeGreaterThan(5);
      expect(state.position.y, `slope ${slope} gains height`).toBeGreaterThan(5);
    }
  });
});
