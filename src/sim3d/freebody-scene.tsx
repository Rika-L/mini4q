"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { KLVisualScene } from "@/jiangmen/types";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualMeshBuffer } from "@/render3d/visual-geometry";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import { startPoseForLane, VehicleSimulation, stateQuaternion } from "./vehicle";
import { CorridorGuide } from "./corridor";
import { stepFollowCameraYaw, type FollowCameraState } from "./camera-follow";
import type { VehicleTelemetry } from "./freebody-types";
import { MiniCarModel } from "./mini-car-model";

const CAR_HEIGHT = 0.045;
/** E2E 报告里的车道索引固定为五条，避免每帧重建数组。 */
const LANE_INDICES = Array.from({ length: 5 }, (_, index) => index);

/** Convert a real frame delta into simulated time, with a stall guard. */
export function simulationDeltaFor(rawDelta: number, rate: number): number {
  return Math.min(rawDelta, 0.05) * rate;
}

const livePose = {
  x: 0, y: 0, z: 0,
  qx: 0, qy: 0, qz: 0, qw: 1,
  roll: 0,
  pitch: 0,
  speed: 0,
  ready: false,
};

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
  return (
    <mesh geometry={geometry} position={buffer.key === "ground" ? [0, -0.25, 0] : undefined} renderOrder={buffer.renderOrder ?? 0}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

type ControlsRef = ElementRef<typeof OrbitControls>;

function CameraRig({ controls, center, span }: { controls: React.RefObject<ControlsRef | null>; center: [number, number, number]; span: number }) {
  const { camera } = useThree();
  const mode = useFreeBodySimStore((state) => state.cameraMode);
  const saved = useRef<{ position: THREE.Vector3; target: THREE.Vector3; fov: number } | null>(null);
  const fitted = useRef(false);
  const cameraYawState = useRef<FollowCameraState>({ yaw: 0, ready: false });
  const onboardYawState = useRef<FollowCameraState>({ yaw: 0, ready: false });
  const cameraTarget = useRef(new THREE.Vector3());
  const cameraPosition = useRef(new THREE.Vector3());
  const cameraReady = useRef(false);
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
    }
    if (mode === "onboard") {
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
    const delta = Math.min(rawDelta, 0.1);
    if (mode === "onboard") {
      const yaw = stepFollowCameraYaw(
        onboardYawState.current,
        { yaw: rawYaw },
        delta,
        { yawTimeConstant: 0.08 },
      );
      temp.smoothedForward.set(Math.sin(yaw), 0, Math.cos(yaw));
      temp.eye.copy(temp.target).addScaledVector(temp.smoothedForward, 0.18);
      temp.eye.y += 0.04;
      camera.position.copy(temp.eye);
      temp.lookAt.copy(temp.eye).addScaledVector(temp.smoothedForward, 2);
      camera.lookAt(temp.lookAt);
      const windowRef = window as unknown as Record<string, unknown>;
      windowRef.__sim3dCameraE2E = {
        t: performance.now(),
        mode,
        yaw,
        position: temp.eye.toArray(),
        target: temp.lookAt.toArray(),
      };
      return;
    }
    if (mode !== "follow") return;

    const carTarget = temp.target;
    const cameraEyeHeight = 1.6 * Math.max(0.9, Math.cos(livePose.roll) * Math.cos(livePose.pitch));
    const teleported = cameraReady.current && cameraTarget.current.distanceToSquared(carTarget) > 1.44;
    if (!cameraReady.current || teleported) {
      cameraYawState.current = { yaw: rawYaw, ready: true };
      cameraTarget.current.copy(carTarget);
      temp.smoothedForward.set(Math.sin(rawYaw), 0, Math.cos(rawYaw));
      cameraPosition.current.copy(carTarget).addScaledVector(temp.smoothedForward, -0.9);
      cameraPosition.current.y += cameraEyeHeight;
      cameraReady.current = true;
    }

    stepFollowCameraYaw(cameraYawState.current, { yaw: rawYaw }, delta);
    const cameraYaw = cameraYawState.current.yaw;
    cameraTarget.current.lerp(carTarget, 1 - Math.exp(-delta / 0.18));

    temp.forward.set(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
    temp.desired.copy(cameraTarget.current).addScaledVector(temp.forward, -0.9);
    temp.desired.y += cameraEyeHeight;
    cameraPosition.current.lerp(temp.desired, 1 - Math.exp(-delta / 0.24));
    camera.position.copy(cameraPosition.current);
    camera.lookAt(cameraTarget.current);
    const windowRef = window as unknown as Record<string, unknown>;
    windowRef.__sim3dCameraE2E = {
      t: performance.now(),
      mode,
      yaw: cameraYaw,
      position: camera.position.toArray(),
      target: cameraTarget.current.toArray(),
    };
    if (controls.current) {
      controls.current.enabled = false;
      controls.current.target.copy(cameraTarget.current);
    }
  });
  return null;
}

function Vehicle({ scene, resetKey, lane, startUid }: { scene: KLVisualScene; resetKey: number; lane: number; startUid?: string }) {
  const meshRef = useRef<THREE.Group>(null);
  const vehicle = useMemo(() => new VehicleSimulation(scene, {}, CorridorGuide.buildFromStartFace(scene, startUid, lane)), [scene, lane, startUid]);
  const lastEmit = useRef(0);

  useEffect(() => {
    const start = startPoseForLane(scene, lane, { startUid });
    if (start) vehicle.reset(start.position, start.yaw);
  }, [scene, vehicle, resetKey]);

  useFrame((_, rawDelta) => {
    const store = useFreeBodySimStore.getState();
    vehicle.setParams(store.params);
    vehicle.setPowered(store.playing);
    vehicle.setBraking(store.braking);
    const simulationDelta = simulationDeltaFor(rawDelta, store.rate);
    const events = vehicle.update(simulationDelta);
    if (store.playing) store.advance(simulationDelta);
    const state = vehicle.getState();
    const quaternion = stateQuaternion(state);
    const renderPose = vehicle.getRenderPose();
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
      const q = quaternion;
      // stateQuaternion is YXZ; yaw lives on the Y axis, so +Z forward is (sin(2*atan2(qy,qw)), 0, cos(...)).
      const heading = 2 * Math.atan2(q[1], q[3]);
      const forwardX = Math.sin(heading);
      const forwardZ = Math.cos(heading);
      const windowRef = window as unknown as Record<string, unknown>;
      windowRef.__sim3dE2E = {
        lane,
        x: state.position.x,
        y: state.position.y,
        z: state.position.z,
        distances: LANE_INDICES,
        progress: state.distance,
        speed: state.speed,
        airborne: !state.grounded,
        uid: state.uid,
        laneIndex: state.laneIndex,
        t: store.time,
        hit: state.grounded,
        quaternion: q,
        forward: [forwardX, 0, forwardZ],
        hereY: state.surfaceY,
        rawGroundY: state.surfaceY,
        visibleGroundY: state.surfaceY,
        freeBody: true,
        guideYawDelta: state.guideYawDelta,
        wallVelocityYawDelta: state.wallVelocityYawDelta,
        wallTangentYawDelta: state.wallTangentYawDelta,
        wallContacts: state.wallContacts,
        wallImpulse: state.wallImpulse,
        guideSuppressed: state.guideSuppressed,
        yaw: state.yaw,
        pitch: state.pitch,
        roll: state.roll,
      };
    }

    if (events.length || now - lastEmit.current > 100) {
      lastEmit.current = now;
      const telemetry: VehicleTelemetry = {
        position: [state.position.x, state.position.y, state.position.z],
        quaternion,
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
      if (events.length) store.addEvents(events);
    }
  });

  return (
    <group ref={meshRef} visible={useFreeBodySimStore.getState().cameraMode !== "onboard"}>
      <MiniCarModel />
    </group>
  );
}

function SceneContents({ scene, resetKey, lane, startUid }: { scene: KLVisualScene; resetKey: number; lane: number; startUid?: string }) {
  const geometry = useMemo(() => buildVisualGeometry(scene), [scene]);
  const controls = useRef<ControlsRef>(null);
  const center = useMemo<[number, number, number]>(() => {
    const bounds = geometry.bounds;
    if (!Number.isFinite(bounds.minX)) return [0, 0, 0];
    return [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2, (bounds.minZ + bounds.maxZ) / 2];
  }, [geometry.bounds]);
  const span = useMemo(() => {
    const bounds = geometry.bounds;
    return Math.max(1, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  }, [geometry.bounds]);

  return (
    <>
      <color attach="background" args={[VISUAL_SCENE_BACKGROUND]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#1c2733" />
      <directionalLight position={[2, 6, 3]} intensity={1.1} castShadow />
      {geometry.meshes.map((buffer) => <StaticMesh key={buffer.key} buffer={buffer} />)}
      <Vehicle key={`${resetKey}-${lane}`} scene={scene} resetKey={resetKey} lane={lane} startUid={startUid} />
      <OrbitControls ref={controls} makeDefault enableDamping target={[0, 0, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />
      <CameraRig controls={controls} center={center} span={span} />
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



