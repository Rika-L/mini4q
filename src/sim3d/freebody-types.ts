/** Units are three.js world units: 1 unit = 1 m, +Y is up. */

/** 可选车道总数（索引 0～LANE_COUNT-1），场景与状态共用。 */
export const LANE_COUNT = 5;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PhysicsParams {
  massKg: number;
  engineForce: number;
  /** Launch torque multiplier over `engineForce` at rest (e.g. 1.6 = 60% more). */
  stallForce: number;
  brakeForce: number;
  rollingResistance: number;
  dragCoefficient: number;
  /** Lateral velocity relaxation rate (1/s) used by the tire model. */
  wheelGrip: number;
  /** Effective lateral grip as a friction coefficient (g limit) for saturation. */
  lateralGripMu: number;
  /** How much longitudinal demand steals lateral grip (0 = none, 1 = full circle). */
  frictionCircleStrength: number;
  /** Front/rear load bias: >0 gives the rear more grip under power. */
  driveBias: number;
  wallFriction: number;
  wallAssist: number;
  restitution: number;
  gravity: number;
  maxSpeed: number;
}

export const DEFAULT_PHYSICS_PARAMS: PhysicsParams = {
  massKg: 0.15,
  engineForce: 1.6,
  stallForce: 1.6,
  brakeForce: 1.2,
  rollingResistance: 0.012,
  dragCoefficient: 0.012,
  wheelGrip: 9,
  lateralGripMu: 0.95,
  frictionCircleStrength: 0.5,
  driveBias: 0.1,
  // Exponential tangential retention is exp(-wallFriction * dt) per contact
  // step, so a full second of scraping keeps exp(-0.008) ≈ 99.2% of speed.
  // Higher values stall the guide dead-ends and cause reverse travel.
  wallFriction: 0.008,
  // Effective yaw assist rate in rad/s. Values above MAX_GUIDE_YAW_RATE (4)
  // and the wall-tangent cap (3) are clamped, so keep the default inside the
  // useful range instead of a nominal 22 that was silently clamped.
  wallAssist: 4,
  restitution: 0.02,
  gravity: 9.81,
  maxSpeed: 3.2,
};

export const PHYSICS_PARAM_LIMITS: Record<keyof PhysicsParams, readonly [number, number]> = {
  massKg: [0.01, 2],
  engineForce: [0, 50],
  stallForce: [1, 20],
  brakeForce: [0, 50],
  rollingResistance: [0, 1],
  dragCoefficient: [0, 1],
  wheelGrip: [0.1, 100],
  lateralGripMu: [0.05, 5],
  frictionCircleStrength: [0, 1],
  driveBias: [0, 1],
  wallFriction: [0, 5],
  wallAssist: [0, 20],
  restitution: [0, 1],
  gravity: [0, 30],
  maxSpeed: [0.1, 50],
};

/** Ranges exposed by the tuning sliders: deliberately narrower than the
 * safety clamp above so users cannot dial values that break the simulation. */
export const PHYSICS_PARAM_UI_RANGES: Partial<Record<keyof PhysicsParams, readonly [number, number]>> = {
  maxSpeed: [1, 15],
  engineForce: [0.1, 8],
  wheelGrip: [1, 20],
  lateralGripMu: [0.2, 2],
  frictionCircleStrength: [0, 1],
  wallAssist: [0, 4],
  wallFriction: [0, 0.1],
  brakeForce: [0.2, 4],
};

export type VehicleEventType = "wall" | "airborne" | "landing" | "offtrack";

export interface VehicleEvent {
  type: VehicleEventType;
  t: number;
  speed: number;
  position: Vec3;
  uid: string | null;
  magnitude?: number;
}

export interface VehicleState {
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  yawRate: number;
  pitch: number;
  roll: number;
  grounded: boolean;
  airborneTime: number;
  speed: number;
  distance: number;
  time: number;
  uid: string | null;
  laneIndex: number | null;
  surfaceY: number;
  guideYawDelta: number;
  wallVelocityYawDelta: number;
  wallTangentYawDelta: number;
  wallContacts: number;
  wallImpulse: number;
  guideSuppressed: boolean;
  /** Lateral acceleration the tyres can currently supply (m/s^2). */
  lateralGripLimit: number;
  /** True when the requested cornering acceleration exceeds tyre grip. */
  slipping: boolean;
  braking: boolean;
}

export interface VehicleTelemetry {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  speed: number;
  grounded: boolean;
  braking: boolean;
  distance: number;
  time: number;
  uid: string | null;
  laneIndex: number | null;
  lateralGripLimit: number;
  slipping: boolean;
}

export type SimCameraMode = "orbit" | "follow" | "onboard";

/** 可选播放倍率，工具栏按钮、快捷键与运行时共用同一组值。 */
export const SIM_PLAYBACK_RATES = [0.5, 1, 2] as const;


