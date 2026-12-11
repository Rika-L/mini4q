/** Units are three.js world units: 1 unit = 1 m, +Y is up. */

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


