/** Units are three.js world units: 1 unit = 1 m, +Y is up. */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PhysicsParams {
  massKg: number;
  engineForce: number;
  brakeForce: number;
  rollingResistance: number;
  dragCoefficient: number;
  wheelGrip: number;
  wallFriction: number;
  wallAssist: number;
  restitution: number;
  gravity: number;
  maxSpeed: number;
}

export const DEFAULT_PHYSICS_PARAMS: PhysicsParams = {
  massKg: 0.15,
  engineForce: 1.6,
  brakeForce: 1.2,
  rollingResistance: 0.012,
  dragCoefficient: 0.012,
  wheelGrip: 9,
  wallFriction: 0.08,
  wallAssist: 22,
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
}

export interface VehicleTelemetry {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  speed: number;
  grounded: boolean;
  distance: number;
  time: number;
  uid: string | null;
  laneIndex: number | null;
}

export type SimCameraMode = "orbit" | "follow" | "onboard";


