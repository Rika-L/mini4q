"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { KLVisualScene } from "@/jiangmen/types";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualBounds, type VisualMeshBuffer } from "@/render3d/visual-geometry";
import { finiteMidpoint } from "@/render3d/geometry";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import { startPoseForLane, VehicleSimulation, type RenderPose } from "./vehicle";
import { CorridorGuide } from "./corridor";
import { cachedOnboardCameraOptions, cachedTeleportFollowCameraOptions, followPositionTimeConstant, stepFollowCameraYaw, type FollowCameraState } from "./camera-follow";
import { LANE_COUNT, type SimCameraMode, type VehicleState, type VehicleTelemetry } from "./freebody-types";
import { MiniCarModel } from "./mini-car-model";
import { selectVehicleModelVisible } from "./vehicle-visibility";

/** E2E 报告里的车道索引按 LaneCount 生成一次，避免每帧重建数组。 */
const LANE_INDICES = Array.from({ length: LANE_COUNT }, (_, index) => index);

/** 遥测朝向计算每帧复用同一组向量/四元数，避免高频 GC 抖动。 */
const telemetryForwardScratch = new THREE.Vector3();
const telemetryQuaternionScratch = new THREE.Quaternion();
/** useFrame 每帧复用渲染位姿与帧证据对象，避免逐帧分配。 */
const renderPoseScratch: RenderPose = {
  position: { x: 0, y: 0, z: 0 },
  quaternion: [0, 0, 0, 0],
  pitch: 0,
  roll: 0,
};
const frameTelemetryScratch = { wallContacts: 0, wallImpulse: 0 };
/** 相机跟随采样对象逐帧复用；stepFollowCameraYaw 只读不持有。 */
const onboardCameraSampleScratch = { yaw: 0 };
const followCameraSampleScratch = { yaw: 0, speed: 0 };
/** 相机 E2E 快照每帧覆盖同一对象与数组；消费方都在同一帧内同步拷贝字段，不持有引用。 */
const cameraE2EScratch: {
  t: number;
  mode: SimCameraMode;
  yaw: number;
  position: [number, number, number];
  target: [number, number, number];
} = {
  t: 0,
  mode: "orbit",
  yaw: 0,
  position: [0, 0, 0],
  target: [0, 0, 0],
};
const vehicleStateScratch: VehicleState = {
  position: { x: 0, y: 0, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
  yaw: 0,
  yawRate: 0,
  pitch: 0,
  roll: 0,
  grounded: false,
  airborneTime: 0,
  speed: 0,
  distance: 0,
  time: 0,
  uid: null,
  laneIndex: null,
  surfaceY: 0,
  guideYawDelta: 0,
  wallVelocityYawDelta: 0,
  wallTangentYawDelta: 0,
  wallContacts: 0,
  wallImpulse: 0,
  guideSuppressed: false,
  lateralGripLimit: 0,
  slipping: false,
  braking: false,
};

/** E2E 快照每帧覆盖同一对象；消费方（page.evaluate）读取后立即序列化，不持有引用。 */
const e2eSnapshot: Record<string, unknown> & {
  forward: number[];
} = {
  distances: LANE_INDICES,
  telemetryVersion: 2,
  freeBody: true,
  forward: [0, 0, 1],
};

/** Convert a real frame delta into simulated time, with a stall guard. */
export function simulationDeltaFor(rawDelta: number, rate: number): number {
  const safeDelta = Number.isFinite(rawDelta) ? Math.max(0, Math.min(rawDelta, 0.05)) : 0;
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return safeDelta * safeRate;
}

/** Camera target for the freebody scene; safe for large finite bounds. */
export function freebodyBoundsCenter(bounds: VisualBounds): [number, number, number] {
  if (!bounds || !Number.isFinite(bounds.minX)) return [0, 0, 0];
  return [
    finiteMidpoint(bounds.minX, bounds.maxX),
    finiteMidpoint(bounds.minY, bounds.maxY),
    finiteMidpoint(bounds.minZ, bounds.maxZ),
  ];
}

/** Camera span for the freebody scene; avoids Infinity from subtracting extreme finite bounds. */
export function freebodyBoundsSpan(bounds: VisualBounds): number {
  if (!bounds || !Number.isFinite(bounds.minX)) return 1;
  const horizontal = Math.max(
    bounds.maxX - bounds.minX,
    bounds.maxZ - bounds.minZ,
  );
  return Number.isFinite(horizontal) ? Math.max(1, horizontal) : Number.MAX_VALUE;
}

const livePose = {
  x: 0, y: 0, z: 0,
  qx: 0, qy: 0, qz: 0, qw: 1,
  roll: 0,
  pitch: 0,
  speed: 0,
  ready: false,
};

export interface StaticMeshMaterialProps {
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
  polygonOffset: boolean;
  polygonOffsetFactor: number;
  polygonOffsetUnits: number;
}

/**
 * Map a visual mesh's transparency/depth flags onto three.js material props.
 * The editor preview applies these in its StaticMesh; the freebody scene must
 * use the same mapping so drop-face cliff segments stay translucent and
 * coplanar rails keep their depth bias instead of rendering fully opaque.
 */
export function staticMeshMaterialProps(buffer: VisualMeshBuffer): StaticMeshMaterialProps {
  const requestedOpacity = buffer.opacity;
  const requestedFactor = buffer.polygonOffsetFactor;
  const requestedUnits = buffer.polygonOffsetUnits;
  const opacity = Number.isFinite(requestedOpacity) ? Math.max(0, Math.min(1, requestedOpacity!)) : 1;
  const polygonOffsetFactor = Number.isFinite(requestedFactor) ? requestedFactor! : 0;
  const polygonOffsetUnits = Number.isFinite(requestedUnits) ? requestedUnits! : 0;
  const transparent = typeof buffer.transparent === "boolean" ? buffer.transparent : false;
  const depthWrite = typeof buffer.depthWrite === "boolean" ? buffer.depthWrite : true;
  return {
    transparent,
    opacity,
    depthWrite,
    polygonOffset: polygonOffsetFactor !== 0 || polygonOffsetUnits !== 0,
    polygonOffsetFactor,
    polygonOffsetUnits,
  };
}
function StaticMesh({ buffer }: { buffer: VisualMeshBuffer }) {
  const geometry = useMemo(() => {
    if (buffer.indices.length === 0) return null;
    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.BufferAttribute(buffer.positions, 3));
    result.setAttribute("color", new THREE.BufferAttribute(buffer.colors, 3));
    result.setIndex(new THREE.BufferAttribute(buffer.indices, 1));
    return result;
  }, [buffer]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  const material = staticMeshMaterialProps(buffer);
  return (
    <mesh geometry={geometry} position={buffer.key === "ground" ? [0, -0.25, 0] : undefined} renderOrder={buffer.renderOrder ?? 0}>
      <meshBasicMaterial
        vertexColors
        transparent={material.transparent}
        opacity={material.opacity}
        depthWrite={material.depthWrite}
        polygonOffset={material.polygonOffset}
        polygonOffsetFactor={material.polygonOffsetFactor}
        polygonOffsetUnits={material.polygonOffsetUnits}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

type ControlsRef = ElementRef<typeof OrbitControls>;

function CameraRig({ controls, center, span, resetKey, lane }: {
  controls: React.RefObject<ControlsRef | null>;
  center: [number, number, number];
  span: number;
  resetKey: number;
  lane: number;
}) {
  const { camera } = useThree();
  const mode = useFreeBodySimStore((state) => state.cameraMode);
  const rate = useFreeBodySimStore((state) => state.rate);
  const saved = useRef<{ position: THREE.Vector3; target: THREE.Vector3; fov: number } | null>(null);
  const fitted = useRef(false);
  const cameraYawState = useRef<FollowCameraState>({ yaw: 0, ready: false });
  const onboardYawState = useRef<FollowCameraState>({ yaw: 0, ready: false });
  const lastResetKey = useRef(resetKey);
  const lastLane = useRef(lane);
  const realignFramesLeft = useRef(0);
  const resetRealign = useRef(false);
  const cameraTarget = useRef(new THREE.Vector3());
  const cameraPosition = useRef(new THREE.Vector3());
  const cameraReady = useRef(false);
  const lastCarPosition = useRef(new THREE.Vector3());
  const hasLastCarPosition = useRef(false);
  const lastOnboardCarPosition = useRef(new THREE.Vector3());
  const hasLastOnboardCarPosition = useRef(false);
  // useFrame 每帧执行；复用临时向量与四元数，避免高频 GC 抖动。
  const scratch = useRef({
    target: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    smoothedForward: new THREE.Vector3(),
    eye: new THREE.Vector3(),
    lookAt: new THREE.Vector3(),
    desired: new THREE.Vector3(),
  });

  useEffect(() => {
    if (!controls.current || fitted.current) return;
    fitted.current = true;
    const distance = Math.max(2, span * 0.9);
    camera.position.set(center[0] + distance * 0.55, center[1] + distance * 0.75, center[2] + distance * 0.55);
    controls.current.target.set(...center);
    controls.current.update();
  }, [camera, controls, center, span]);

  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    if (mode === "follow") {
      cameraReady.current = false;
      cameraYawState.current.ready = false;
      hasLastCarPosition.current = false;
    }
    if (mode === "onboard") {
      // Mirror the follow-mode reset: a camera that was left in onboard mode
      // keeps its unwrapped yaw, which can be ~pi away from the car's current
      // heading after a stint in another mode. Re-entering onboard must start
      // from the live forward heading instead of sweeping back through a
      // stale value (observed as a 170 deg whip in the browser).
      onboardYawState.current.ready = false;
      if (!saved.current) saved.current = { position: camera.position.clone(), target: controls.current?.target.clone() ?? new THREE.Vector3(), fov: perspective.fov };
      if (controls.current) controls.current.enabled = false;
      perspective.fov = 78;
    } else {
      if (saved.current) {
        camera.position.copy(saved.current.position);
        controls.current?.target.copy(saved.current.target);
        perspective.fov = saved.current.fov;
        saved.current = null;
      }
      if (controls.current) controls.current.enabled = true;
    }
    cameraReady.current = false;
    hasLastOnboardCarPosition.current = false;
    perspective.updateProjectionMatrix();
  }, [camera, controls, mode]);

  useFrame((_, rawDelta) => {
    if (!livePose.ready) return;
    const temp = scratch.current;
    temp.target.set(livePose.x, livePose.y, livePose.z);
    temp.quaternion.set(livePose.qx, livePose.qy, livePose.qz, livePose.qw);
    temp.forward.set(0, 0, 1).applyQuaternion(temp.quaternion);
    temp.forward.y = 0;
    if (temp.forward.lengthSq() < 1e-8) temp.forward.set(0, 0, 1);
    temp.forward.normalize();
    const rawYaw = Math.atan2(temp.forward.x, temp.forward.z);
    if (lastResetKey.current !== resetKey || lastLane.current !== lane) {
      // A reset teleports the car back to the start, so there is no camera
      // continuity to preserve: the onboard view must snap to the spawn nose
      // while awaiting the fresh pose. A lane change moves the car only a few
      // metres and keeps its heading, so it keeps the gentle ease (S352).
      resetRealign.current = lastResetKey.current !== resetKey;
      lastResetKey.current = resetKey;
      lastLane.current = lane;
      // Consume the reset/lane change once for both camera modes. Doing it
      // here (before the mode switch) means the follow-mode block below must
      // not wait on these refs again, or it never sees the change and treats
      // the respawn as a teleport, hard-snapping yaw to the spawn heading.
      realignFramesLeft.current = 2;
    }
    if (mode === "onboard") {
      // CameraRig renders before the newly remounted Vehicle, so livePose still
      // carries the previous spawn on the first frame after a reset/lane change.
      // The follow branch below waits out that stale frame with the same
      // realign window; do the same here before snapping the onboard heading,
      // otherwise the first frame locks onto the old heading and then sweeps
      // back to the new spawn over the following frames (up to ~90 deg at
      // speed). Mode switches do not set the window, so those still align on
      // the first frame as the S343 gate requires.
      const staleRealignFrame = realignFramesLeft.current === 2;
      // Capture realignment BEFORE decrementing: the fresh-pose frame drops
      // the counter to zero, but it is still a lane/reset transition that must
      // keep the gentle cap rather than the rate-scaled corner-tracking cap.
      const onboardRealigning = realignFramesLeft.current > 0;
      if (realignFramesLeft.current > 0) realignFramesLeft.current--;
      if (staleRealignFrame) {
        if (resetRealign.current) onboardYawState.current.ready = false;
        return;
      }
      const target = temp.target;
      // A fall respawn does not change resetKey/lane, so the lane realign
      // window above does not cover it. Detect it from the car's own per-frame
      // displacement, exactly like the follow camera (S345), and snap the
      // onboard view to the new spawn heading instead of easing through a
      // ~22 deg error for several frames. Ordinary driving moves far less
      // than 3 m per frame even at 2x; only a genuine teleport does.
      const onboardTeleported = !onboardRealigning &&
        hasLastOnboardCarPosition.current &&
        lastOnboardCarPosition.current.distanceToSquared(target) > 9;
      if (onboardTeleported) onboardYawState.current.ready = false;
      lastOnboardCarPosition.current.copy(target);
      hasLastOnboardCarPosition.current = true;
      const delta = Math.min(rawDelta, 0.1);
      if (resetRealign.current) onboardYawState.current.ready = false;
      onboardCameraSampleScratch.yaw = rawYaw;
      const yaw = stepFollowCameraYaw(
        onboardYawState.current,
        onboardCameraSampleScratch,
        delta,
        // Tuning lives in onboardCameraOptions (camera-follow.ts): the time
        // constant and normal yaw cap scale with playback rate while lane/reset
        // realigning keeps a fixed, gentle cap.
        cachedOnboardCameraOptions(rate, onboardRealigning && !resetRealign.current),
      );
      temp.smoothedForward.set(Math.sin(yaw), 0, Math.cos(yaw));
      temp.eye.copy(temp.target).addScaledVector(temp.smoothedForward, 0.18);
      temp.eye.y += 0.04;
      camera.position.copy(temp.eye);
      temp.lookAt.copy(temp.eye).addScaledVector(temp.smoothedForward, 2);
      camera.lookAt(temp.lookAt);
      const windowRef = window as unknown as Record<string, unknown>;
      cameraE2EScratch.t = performance.now();
      cameraE2EScratch.mode = mode;
      cameraE2EScratch.yaw = yaw;
      cameraE2EScratch.position[0] = temp.eye.x;
      cameraE2EScratch.position[1] = temp.eye.y;
      cameraE2EScratch.position[2] = temp.eye.z;
      cameraE2EScratch.target[0] = temp.lookAt.x;
      cameraE2EScratch.target[1] = temp.lookAt.y;
      cameraE2EScratch.target[2] = temp.lookAt.z;
      windowRef.__sim3dCameraE2E = cameraE2EScratch;
      return;
    }
    if (mode !== "follow") return;

    const carTarget = temp.target;
    const cameraEyeHeight = 1.6 * Math.max(0.9, Math.cos(livePose.roll) * Math.cos(livePose.pitch));
    // CameraRig renders before the newly remounted Vehicle, so livePose still
    // contains the old spawn on the first frame after a reset. Wait one frame
    // before re-anchoring to avoid a stale-position teleport snap.
    const intentionalRealign = realignFramesLeft.current > 0;
    const staleRealignFrame = realignFramesLeft.current === 2;
    if (intentionalRealign) realignFramesLeft.current--;
    // Detect a genuine teleport from the car's own per-frame movement, not
    // from the lag of the smoothed camera target. At ~8 m/s the target sits a
    // legitimate speed * 0.18s ~= 1.44 m behind the car, so the old 1.2 m
    // target-lag threshold fired every few frames and hard-snapped the chase
    // yaw by 25-33 deg on fast laps. A respawn moves the car several metres in
    // one frame; ordinary driving at 2x rate and max speed moves at most
    // ~1.5 m, so 3 m cleanly separates the two.
    const teleported = cameraReady.current && !intentionalRealign &&
      hasLastCarPosition.current &&
      lastCarPosition.current.distanceToSquared(carTarget) > 9;
    const freshRealign = intentionalRealign && !staleRealignFrame;
    if (!cameraReady.current || teleported || freshRealign) {
      if (!cameraYawState.current.ready || teleported) {
        cameraYawState.current = { yaw: rawYaw, ready: true };
      } else if (freshRealign) {
        // The lane change intentionally re-anchors position, but a hard yaw
        // snap is visible during switching. Ease the heading within the same
        // frame-rate-independent rate cap used for ordinary following.
        const delta = Math.min(rawDelta, 0.1);
        followCameraSampleScratch.yaw = rawYaw;
        followCameraSampleScratch.speed = livePose.speed;
        stepFollowCameraYaw(
          cameraYawState.current,
          followCameraSampleScratch,
          delta,
          cachedTeleportFollowCameraOptions(rate, true),
        );
      }
      // Re-anchor position to the new spawn immediately. The heading is eased
      // with the faster constant above and then kept by the common follow
      // step below; earlier variants that hard-snapped here produced a whip.
      cameraTarget.current.copy(carTarget);
      temp.smoothedForward.set(Math.sin(cameraYawState.current.yaw), 0, Math.cos(cameraYawState.current.yaw));
      cameraPosition.current.copy(carTarget).addScaledVector(temp.smoothedForward, -0.9);
      cameraPosition.current.y += cameraEyeHeight;
      cameraReady.current = true;
    }

    const delta = Math.min(rawDelta, 0.1);
    // Position teleports and intentional lane/reset realignments are handled
    // above. A heading-only delta above PI/2 can still be a legitimate spawn
    // heading after reset, so never hard-snap it here; smoothing is stable.
    followCameraSampleScratch.yaw = rawYaw;
    followCameraSampleScratch.speed = livePose.speed;
    stepFollowCameraYaw(cameraYawState.current, followCameraSampleScratch, delta, cachedTeleportFollowCameraOptions(rate, false));
    const cameraYaw = cameraYawState.current.yaw;
    const targetTimeConstant = followPositionTimeConstant(0.18, rate);
    const eyeTimeConstant = followPositionTimeConstant(0.24, rate);
    cameraTarget.current.lerp(carTarget, 1 - Math.exp(-delta / targetTimeConstant));
    lastCarPosition.current.copy(carTarget);
    hasLastCarPosition.current = true;

    temp.forward.set(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
    temp.desired.copy(cameraTarget.current).addScaledVector(temp.forward, -0.9);
    temp.desired.y += cameraEyeHeight;
    cameraPosition.current.lerp(temp.desired, 1 - Math.exp(-delta / eyeTimeConstant));
    camera.position.copy(cameraPosition.current);
    camera.lookAt(cameraTarget.current);
    const windowRef = window as unknown as Record<string, unknown>;
    cameraE2EScratch.t = performance.now();
    cameraE2EScratch.mode = mode;
    cameraE2EScratch.yaw = cameraYaw;
    cameraE2EScratch.position[0] = camera.position.x;
    cameraE2EScratch.position[1] = camera.position.y;
    cameraE2EScratch.position[2] = camera.position.z;
    cameraE2EScratch.target[0] = cameraTarget.current.x;
    cameraE2EScratch.target[1] = cameraTarget.current.y;
    cameraE2EScratch.target[2] = cameraTarget.current.z;
    windowRef.__sim3dCameraE2E = cameraE2EScratch;
    if (controls.current) {
      controls.current.enabled = false;
      controls.current.target.copy(cameraTarget.current);
    }
  });
  return null;
}

function Vehicle({ scene, resetKey, lane, startUid }: { scene: KLVisualScene; resetKey: number; lane: number; startUid?: string }) {
  const meshRef = useRef<THREE.Group>(null);
  const modelVisible = useFreeBodySimStore(selectVehicleModelVisible);
  const vehicle = useMemo(() => new VehicleSimulation(scene, {}, CorridorGuide.buildFromStartFace(scene, startUid, lane)), [scene, lane, startUid]);
  const lastEmit = useRef(0);

  useEffect(() => {
    const start = startPoseForLane(scene, lane, { startUid });
    if (start) vehicle.reset(start.position, start.yaw);
  }, [scene, vehicle, resetKey, lane, startUid]);

  useFrame((_, rawDelta) => {
    const store = useFreeBodySimStore.getState();
    vehicle.setParams(store.params);
    vehicle.setPowered(store.playing);
    vehicle.setBraking(store.braking);
    const simulationDelta = simulationDeltaFor(rawDelta, store.rate);
    const events = vehicle.update(simulationDelta);
    if (store.playing) store.advance(simulationDelta);
    vehicle.writeState(vehicleStateScratch);
    const state = vehicleStateScratch;
    vehicle.writeFrameTelemetry(frameTelemetryScratch);
    vehicle.writeRenderPose(renderPoseScratch);
    const frameTelemetry = frameTelemetryScratch;
    const renderPose = renderPoseScratch;
    const renderQuaternion = renderPose.quaternion;

    if (meshRef.current) {
      meshRef.current.position.set(renderPose.position.x, renderPose.position.y, renderPose.position.z);
      meshRef.current.quaternion.set(renderQuaternion[0], renderQuaternion[1], renderQuaternion[2], renderQuaternion[3]);
    }
    livePose.x = renderPose.position.x;
    livePose.y = renderPose.position.y;
    livePose.z = renderPose.position.z;
    livePose.qx = renderQuaternion[0];
    livePose.qy = renderQuaternion[1];
    livePose.qz = renderQuaternion[2];
    livePose.qw = renderQuaternion[3];
    livePose.roll = renderPose.roll;
    livePose.pitch = renderPose.pitch;
    livePose.speed = state.speed;
    livePose.ready = true;

    const now = performance.now();
    if (typeof window !== "undefined") {
      // Report the same projected +Z heading that the camera uses. Deriving
      // yaw from qy/qw alone is exact only on flat ground; pitch and roll on
      // banked changers made the telemetry disagree with the rendered car by
      // several degrees.
      telemetryQuaternionScratch.set(renderQuaternion[0], renderQuaternion[1], renderQuaternion[2], renderQuaternion[3]);
      const telemetryForward = telemetryForwardScratch.set(0, 0, 1).applyQuaternion(telemetryQuaternionScratch);
      telemetryForward.y = 0;
      if (telemetryForward.lengthSq() < 1e-8) telemetryForward.set(0, 0, 1);
      telemetryForward.normalize();
      const forwardX = telemetryForward.x;
      const forwardZ = telemetryForward.z;
      const windowRef = window as unknown as Record<string, unknown>;
      e2eSnapshot.lane = lane;
      e2eSnapshot.x = state.position.x;
      e2eSnapshot.y = state.position.y;
      e2eSnapshot.z = state.position.z;
      e2eSnapshot.progress = state.distance;
      e2eSnapshot.speed = state.speed;
      e2eSnapshot.airborne = !state.grounded;
      e2eSnapshot.uid = state.uid;
      e2eSnapshot.laneIndex = state.laneIndex;
      e2eSnapshot.t = store.time;
      e2eSnapshot.hit = state.grounded;
      e2eSnapshot.quaternion = renderQuaternion;
      e2eSnapshot.forward[0] = forwardX;
      e2eSnapshot.forward[1] = 0;
      e2eSnapshot.forward[2] = forwardZ;
      e2eSnapshot.hereY = state.surfaceY;
      e2eSnapshot.rawGroundY = state.surfaceY;
      e2eSnapshot.visibleGroundY = state.surfaceY;
      e2eSnapshot.guideYawDelta = state.guideYawDelta;
      e2eSnapshot.wallVelocityYawDelta = state.wallVelocityYawDelta;
      e2eSnapshot.wallTangentYawDelta = state.wallTangentYawDelta;
      e2eSnapshot.wallContacts = frameTelemetry.wallContacts;
      e2eSnapshot.wallImpulse = frameTelemetry.wallImpulse;
      e2eSnapshot.guideSuppressed = state.guideSuppressed;
      e2eSnapshot.braking = state.braking;
      e2eSnapshot.yaw = state.yaw;
      e2eSnapshot.pitch = state.pitch;
      e2eSnapshot.roll = state.roll;
      windowRef.__sim3dE2E = e2eSnapshot;
    }

    if (events.length || now - lastEmit.current > 100) {
      lastEmit.current = now;
      const telemetry: VehicleTelemetry = {
        position: [state.position.x, state.position.y, state.position.z],
        quaternion: [...renderQuaternion] as [number, number, number, number],
        speed: state.speed,
        grounded: state.grounded,
        braking: state.braking,
        distance: state.distance,
        time: store.time,
        uid: state.uid,
        laneIndex: state.laneIndex,
        lateralGripLimit: state.lateralGripLimit,
        slipping: state.slipping,
      };
      useFreeBodySimStore.setState({ telemetry });
      store.pushSpeedSample(state.speed * 3.6, events);
    }
  });

  return (
    <group ref={meshRef} visible={modelVisible}>
      <MiniCarModel />
    </group>
  );
}

function SceneContents({ scene, resetKey, lane, startUid }: { scene: KLVisualScene; resetKey: number; lane: number; startUid?: string }) {
  const geometry = useMemo(() => buildVisualGeometry(scene), [scene]);
  const controls = useRef<ControlsRef>(null);
  const center = useMemo<[number, number, number]>(() => freebodyBoundsCenter(geometry.bounds), [geometry.bounds]);
  const span = useMemo(() => freebodyBoundsSpan(geometry.bounds), [geometry.bounds]);

  return (
    <>
      <color attach="background" args={[VISUAL_SCENE_BACKGROUND]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#1c2733" />
      <directionalLight position={[2, 6, 3]} intensity={1.1} castShadow />
      {geometry.meshes.map((buffer) => <StaticMesh key={buffer.key} buffer={buffer} />)}
      <Vehicle key={`${resetKey}-${lane}`} scene={scene} resetKey={resetKey} lane={lane} startUid={startUid} />
      <OrbitControls ref={controls} makeDefault enableDamping target={[0, 0, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />
      <CameraRig controls={controls} center={center} span={span} resetKey={resetKey} lane={lane} />
    </>
  );
}

export interface SimSceneProps {
  scene: KLVisualScene;
  trackId: string;
  resetKey: number;
}

export default function FreeBodySimScene({ scene, trackId, resetKey, lane = 2, startUid }: SimSceneProps & { lane?: number; startUid?: string }) {
  return (
    <div className="absolute inset-0 touch-none" style={{ backgroundColor: VISUAL_SCENE_BACKGROUND }}>
      <Canvas key={trackId} shadows camera={{ fov: 48, near: 0.02, far: 500 }} dpr={[1, 2]}>
        <SceneContents scene={scene} resetKey={resetKey} lane={lane} startUid={startUid} />
      </Canvas>
    </div>
  );
}



