import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld, UNIT_SCALE } from "./collision";
import { CorridorGuide } from "./corridor";
import {
  DEFAULT_PHYSICS_PARAMS,
  type PhysicsParams,
  type VehicleEvent,
  type VehicleState,
  type Vec3,
} from "./freebody-types";

const RIDE_HEIGHT = 0.045;
const BODY_RADIUS = 0.055;
const FIXED_STEP = 1 / 240;
const MAX_YAW_RATE = Math.PI * 5;
const MAX_GUIDE_YAW_RATE = 4;
const MIN_STEER_SPEED = 1.2;
const MAX_ACCELERATION = 14;

const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale = (a: Vec3, factor: number): Vec3 => ({ x: a.x * factor, y: a.y * factor, z: a.z * factor });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);

function forwardOf(yaw: number): Vec3 {
  return { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
}

function rightOf(yaw: number): Vec3 {
  return { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
}

function angleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

interface RoadFacePose {
  center: Vec3;
  nearSide: Vec3;
  farSide: Vec3;
  yaw: number;
}

function roadFacePose(face: KLVisualScene["faces"][number]): RoadFacePose | null {
  if (face.type !== "road" || (face.points?.length ?? 0) < 4) return null;
  const points = face.points!.slice(0, 4).map((point) => ({
    x: point.x * UNIT_SCALE,
    y: (point.z ?? 0) * UNIT_SCALE,
    z: point.y * UNIT_SCALE,
  }));
  const center = scale(points.reduce(add, { x: 0, y: 0, z: 0 }), 0.25);
  const nearSide = scale(add(points[0]!, points[3]!), 0.5);
  const farSide = scale(add(points[1]!, points[2]!), 0.5);
  const direction = add(farSide, scale(nearSide, -1));
  const yaw = Math.hypot(direction.x, direction.z) > 1e-6 ? Math.atan2(direction.x, direction.z) : 0;
  return { center, nearSide, farSide, yaw };
}

/**
 * Spawn only from visible road geometry. Lane selects a starting surface;
 * after reset the car is a free body and does not follow a lane path.
 */
export function startPoseForLane(
  scene: KLVisualScene,
  lane: number,
  options: { startUid?: string; hint?: { x: number; z: number } } = {},
): { position: Vec3; yaw: number } | null {
  const allFaces = scene.faces ?? [];
  const candidates = allFaces
    .filter((face) => face.laneIndex === lane || (face.laneIndex === undefined && lane === 2))
    .filter((face) => !options.startUid || face.moduleId === options.startUid)
    .map(roadFacePose)
    .filter((pose): pose is RoadFacePose => pose !== null);
  const scoped = candidates.length > 0
    ? candidates
    : allFaces.filter((face) => face.laneIndex === lane).map(roadFacePose).filter((pose): pose is RoadFacePose => pose !== null);
  if (scoped.length === 0) return null;
  const target = options.hint ?? { x: 0, z: 0 };
  const scored = scoped.map((pose) => ({
    pose,
    score: Math.hypot(pose.nearSide.x - target.x, pose.nearSide.z - target.z),
  }));
  scored.sort((left, right) => left.score - right.score);
  const selected = scored[0]!.pose;
  return {
    position: { x: selected.center.x, y: selected.center.y + RIDE_HEIGHT, z: selected.center.z },
    yaw: selected.yaw,
  };
}

/** Backward-compatible middle-lane spawn for tests and callers without a track context. */
export function startPoseFromScene(scene: KLVisualScene): { position: Vec3; yaw: number } | null {
  return startPoseForLane(scene, 2);
}

/** Orientation quaternion from yaw/pitch/roll (YXZ order). */
export function stateQuaternion(state: VehicleState): [number, number, number, number] {
  const halfYaw = state.yaw / 2;
  const halfPitch = state.pitch / 2;
  const halfRoll = state.roll / 2;
  const cy = Math.cos(halfYaw), sy = Math.sin(halfYaw);
  const cp = Math.cos(halfPitch), sp = Math.sin(halfPitch);
  const cr = Math.cos(halfRoll), sr = Math.sin(halfRoll);
  return [
    sy * cp * cr + cy * sp * sr,
    cy * sp * cr - sy * cp * sr,
    cy * cp * sr - sy * sp * cr,
    cy * cp * cr + sy * sp * sr,
  ];
}

export class VehicleSimulation {
  readonly world: CollisionWorld;
  readonly guide: CorridorGuide;
  private readonly scene: KLVisualScene;
  private spawn: { position: Vec3; yaw: number } | null = null;
  private state: VehicleState;
  private params: PhysicsParams;
  private powered = false;
  private accumulator = 0;
  private lastWallEvent = -Infinity;
  private lastLandingEvent = -Infinity;
  private lastSurfaceNormal: Vec3 = { x: 0, y: 1, z: 0 };
  private lowSpeedTime = 0;

  constructor(scene: KLVisualScene, params: Partial<PhysicsParams> = {}, guide?: CorridorGuide) {
    this.world = new CollisionWorld(scene);
    this.guide = guide ?? CorridorGuide.build(scene);
    this.scene = scene;
    this.params = { ...DEFAULT_PHYSICS_PARAMS, ...params };
    const start = startPoseFromScene(scene);
    this.spawn = start ? { position: { ...start.position }, yaw: start.yaw } : null;
    this.state = {
      position: start?.position ?? { x: 0, y: RIDE_HEIGHT, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: start?.yaw ?? 0,
      yawRate: 0,
      pitch: 0,
      roll: 0,
      grounded: true,
      airborneTime: 0,
      speed: 0,
      distance: 0,
      time: 0,
      uid: null,
      laneIndex: null,
      surfaceY: (start?.position.y ?? RIDE_HEIGHT) - RIDE_HEIGHT,
    };
  }

  getState(): VehicleState {
    return { ...this.state, position: { ...this.state.position }, velocity: { ...this.state.velocity } };
  }

  setParams(patch: Partial<PhysicsParams>): void {
    this.params = { ...this.params, ...patch };
  }

  setPowered(powered: boolean): void {
    this.powered = powered;
  }

  setPlaying(playing: boolean): void {
    this.setPowered(playing);
  }

  reset(position: Vec3, yaw: number): void {
    this.spawn = { position: { ...position }, yaw };
    this.state = {
      position: { ...position },
      velocity: { x: 0, y: 0, z: 0 },
      yaw,
      yawRate: 0,
      pitch: 0,
      roll: 0,
      grounded: true,
      airborneTime: 0,
      speed: 0,
      distance: 0,
      time: 0,
      uid: null,
      laneIndex: null,
      surfaceY: position.y - RIDE_HEIGHT,
    };
    this.accumulator = 0;
    this.lowSpeedTime = 0;
  }

  /** Advance by a real-time delta; physics always runs at a fixed step. */
  update(delta: number): VehicleEvent[] {
    this.accumulator += clamp(delta, 0, 0.1);
    const events: VehicleEvent[] = [];
    while (this.accumulator >= FIXED_STEP) {
      this.accumulator -= FIXED_STEP;
      this.step(FIXED_STEP, events);
    }
    return events;
  }

  private step(dt: number, events: VehicleEvent[]): void {
    const state = this.state;
    const params = this.params;
    const previousPosition = { ...state.position };

    const ground = this.world.sampleGround(state.position.x, state.position.z, state.position.y + 0.4, 1.5);
    const groundGap = ground ? state.position.y - RIDE_HEIGHT - ground.y : Infinity;
    const wasGrounded = state.grounded;
    state.grounded = !!ground && groundGap <= 0.035 && state.velocity.y <= 0.35;

    const forward = forwardOf(state.yaw);
    const right = rightOf(state.yaw);

    if (state.grounded && ground) {
      state.position.y = ground.y + RIDE_HEIGHT;
      state.velocity.y = 0;
      this.lastSurfaceNormal = ground.normal;
      state.uid = ground.uid || state.uid;
      state.laneIndex = ground.laneIndex;

      let forwardSpeed = dot(state.velocity, forward);
      let lateralSpeed = dot(state.velocity, right);
      let steeredForward = forward;
      let steeredRight = right;

      const drive = this.powered ? params.engineForce / params.massKg : 0;
      const drag = params.dragCoefficient * forwardSpeed * Math.abs(forwardSpeed);
      const rolling = params.rollingResistance * (forwardSpeed > 0 ? 1 : -1);
      const gravityAlongForward = -params.gravity * (ground.normal.x * forward.x + ground.normal.z * forward.z) * ground.normal.y;
      const acceleration = clamp(drive - drag - rolling + gravityAlongForward, -MAX_ACCELERATION, MAX_ACCELERATION);
      forwardSpeed += acceleration * dt;
      forwardSpeed = clamp(forwardSpeed, -params.maxSpeed * 0.35, params.maxSpeed);

      // Tyres resist sideways motion; walls still supply the real centripetal constraint.
      lateralSpeed *= Math.exp(-params.wheelGrip * dt);

      // The car stays a free rigid body; this only supplies steering intent.
      // The guide is reconstructed from shared road-face edges, with no piece ports or lane order.
      if (this.powered && forwardSpeed > MIN_STEER_SPEED) {
        const target = this.guide.targetAhead(state.position);
        if (target) {
          const dx = target.x - state.position.x;
          const dz = target.z - state.position.z;
          if (Math.hypot(dx, dz) > 1e-6) {
            const targetYaw = Math.atan2(dx, dz);
            const guideYawRate = Math.min(params.wallAssist, MAX_GUIDE_YAW_RATE);
            state.yaw += clamp(angleDelta(state.yaw, targetYaw), -guideYawRate * dt, guideYawRate * dt);
            steeredForward = forwardOf(state.yaw);
            steeredRight = rightOf(state.yaw);
            // Rotate the already-integrated velocity into the new basis instead of
            // projecting the stale pre-step velocity: the latter drops this frame's
            // acceleration every time the guide steers, pinning the car near 1 m/s.
            const integratedVelocity = {
              x: steeredForward.x * forwardSpeed + steeredRight.x * lateralSpeed,
              z: steeredForward.z * forwardSpeed + steeredRight.z * lateralSpeed,
            };
            forwardSpeed = integratedVelocity.x * steeredForward.x + integratedVelocity.z * steeredForward.z;
            lateralSpeed = integratedVelocity.x * steeredRight.x + integratedVelocity.z * steeredRight.z;
          }
        }
      }

      state.velocity = add(scale(steeredForward, forwardSpeed), scale(steeredRight, lateralSpeed));
    } else {
      state.velocity.y -= params.gravity * dt;
      state.airborneTime += dt;
      if (state.position.y < -0.6 && this.spawn) {
        this.reset(this.spawn.position, this.spawn.yaw);
        return;
      }
    }

    state.position = add(state.position, scale(state.velocity, dt));

    const wall = this.world.resolveWalls(state.position, state.velocity, BODY_RADIUS, params.wallFriction, params.restitution, dt);
    if (wall.contacts > 0) {
      state.uid = wall.uid ?? state.uid;
      const horizontalSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      if (state.grounded && horizontalSpeed > 0.15) {
        const desiredYaw = Math.atan2(state.velocity.x, state.velocity.z);
        const turn = clamp(angleDelta(state.yaw, desiredYaw), -MAX_YAW_RATE * dt, MAX_YAW_RATE * dt);
        state.yaw += turn;
        state.yawRate = turn / dt;
        // Roller guidance: turn toward the wall tangent so corners do not dead-end.
        if (wall.normal) {
          const tangent = { x: -wall.normal.z, y: 0, z: wall.normal.x };
          const aligned = tangent.x * forward.x + tangent.z * forward.z >= 0;
          const direction = aligned ? tangent : { x: -tangent.x, y: 0, z: -tangent.z };
          const tangentYaw = Math.atan2(direction.x, direction.z);
          const tangentDelta = angleDelta(state.yaw, tangentYaw);
          state.yaw += clamp(tangentDelta, -params.wallAssist * dt, params.wallAssist * dt);
        }
      }
      if (state.time - this.lastWallEvent > 0.6) {
        this.lastWallEvent = state.time;
        events.push({ type: "wall", t: state.time, speed: horizontalSpeed, position: { ...state.position }, uid: state.uid, magnitude: wall.contacts });
      }
    } else {
      state.yawRate *= Math.exp(-8 * dt);
    }

    // Re-project onto the road after wall correction, so a wall never pushes the car through the floor.
    const afterGround = this.world.sampleGround(state.position.x, state.position.z, state.position.y + 0.4, 1.5);
    if (afterGround && state.position.y <= afterGround.y + RIDE_HEIGHT + 0.02 && state.velocity.y <= 0) {
      state.position.y = afterGround.y + RIDE_HEIGHT;
      state.velocity.y = 0;
      if (!state.grounded && wasGrounded === false && state.airborneTime > 0.08 && state.time - this.lastLandingEvent > 0.5) {
        this.lastLandingEvent = state.time;
        events.push({ type: "landing", t: state.time, speed: length(state.velocity), position: { ...state.position }, uid: afterGround.uid || state.uid });
      }
      state.grounded = true;
      state.airborneTime = 0;
      this.lastSurfaceNormal = afterGround.normal;
      state.uid = afterGround.uid || state.uid;
      state.laneIndex = afterGround.laneIndex;
      state.surfaceY = afterGround.y;
    } else {
      state.grounded = false;
    }

    if (!afterGround && state.position.y < -0.6 && state.time - this.lastLandingEvent > 1) {
      this.lastLandingEvent = state.time;
      events.push({ type: "offtrack", t: state.time, speed: length(state.velocity), position: { ...state.position }, uid: state.uid });
      if (this.spawn) {
        this.reset(this.spawn.position, this.spawn.yaw);
        return;
      }
    }

    // A powered car wedged against geometry gets a small nudge along the wall, avoiding permanent stalls.
    if (state.grounded && this.powered && length(state.velocity) < 0.04) {
      this.lowSpeedTime += dt;
      if (this.lowSpeedTime > 0.8) {
        const tangent = wall.normal ? { x: -wall.normal.z, y: 0, z: wall.normal.x } : forward;
        const tangentLength = Math.hypot(tangent.x, tangent.z);
        if (tangentLength > 0.1) {
          const along = tangent.x * forward.x + tangent.z * forward.z >= 0 ? 1 : -1;
          state.velocity.x += (tangent.x / tangentLength) * along * 0.12;
          state.velocity.z += (tangent.z / tangentLength) * along * 0.12;
        }
        this.lowSpeedTime = 0;
      }
    } else {
      this.lowSpeedTime = 0;
    }

    state.speed = length(state.velocity);
    state.distance += Math.hypot(state.position.x - previousPosition.x, state.position.z - previousPosition.z);
    state.time += dt;

    // Visual tilt: small pitch from longitudinal acceleration, roll from surface banking.
    const targetRoll = Math.asin(clamp(-this.lastSurfaceNormal.x * right.x - this.lastSurfaceNormal.z * right.z, -0.6, 0.6));
    const targetPitch = Math.asin(clamp(this.lastSurfaceNormal.x * forward.x + this.lastSurfaceNormal.z * forward.z, -0.6, 0.6));
    state.roll += (targetRoll - state.roll) * Math.min(1, dt * 5);
    state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 5);
  }
}


