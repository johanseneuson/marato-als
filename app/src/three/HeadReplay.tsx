import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { fill, useT } from "../i18n";
import type { Sensor, Visit } from "../types";
import { domainScore, hasSensor, lossColor } from "./domains";

const AMPLITUDE = (18 * Math.PI) / 180;
const DEG = Math.PI / 180;
const SLOW_MOTION = 0.35;

export function motion(s: Sensor, t: number) {
  const peak = Math.min(200, Math.max(30, s.neck_peak_vel_dps ?? 100)) * DEG;
  const w = (peak / (35 * DEG)) * SLOW_MOTION;
  const jerk = Math.min(1, Math.max(0, (-(s.neck_smoothness ?? -5) - 5) / 5));
  const hesitation = jerk * 1.8 * DEG * Math.sin(w * t * 3 + 0.6);
  const off = Math.min(0.45, s.neck_offplane_ratio ?? 0) * AMPLITUDE * 0.6;
  const s1 = Math.sin(w * t);
  const eased = s1 - 0.08 * s1 * s1 * s1;
  return {
    pitch: AMPLITUDE * eased + hesitation,
    yaw: off * Math.sin(0.5 * w * t + 0.8),
    roll: 0.3 * off * Math.sin(0.65 * w * t + 1.5),
  };
}

/**
 * Crisp Blender-built head bust with AirPods Pro + a clean sagittal dotted crown arc
 * sweeping over the top of the head whose pulse follows the live pitch angle. The pulse uses the body views'
 * colour scale: blue while neck speed holds, orange then red as it drops (neckLoss, same as the whole-body view).
 */
function HeadWithCrownTrail({ sensor, playing, loss }: { sensor: Sensor; playing: boolean; loss: number }) {
  const { scene } = useGLTF("/models/head_airpods.glb");
  const headBone = useRef<THREE.Object3D | null>(null);
  const restRot = useRef(new THREE.Euler());
  const time = useRef(0);

  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => (m.side = THREE.DoubleSide));
        else if (mat) mat.side = THREE.DoubleSide;
      }
    });
    const bone = scene.getObjectByName("Head") ?? null;
    headBone.current = bone;
    if (bone) restRot.current.copy(bone.rotation);
  }, [scene]);

  // 25 fine dots concentric with the cervical neck joint (y = -0.72 + 0.56 = -0.16), radius 1.08
  // (head crown is at r = 0.89 from neck pivot -> constant 0.19 clearance at every pitch angle)
  const ARC_N = 25;
  const ARC_BACK = (-28 * Math.PI) / 180;
  const ARC_FRONT = (34 * Math.PI) / 180;
  const ARC_R = 1.08;
  const arcCenterY = -0.16;
  const arcAngles = useMemo(
    () => Array.from({ length: ARC_N }, (_, i) => ARC_BACK + (i / (ARC_N - 1)) * (ARC_FRONT - ARC_BACK)),
    [ARC_BACK, ARC_FRONT],
  );

  const dotRefs = useRef<(THREE.Mesh | null)[]>([]);
  const colorIdle = useMemo(() => new THREE.Color("#cbd5e1"), []);
  const colorActive = useMemo(() => (loss < 0.25 ? new THREE.Color("#1d4ed8") : lossColor(Math.max(loss, 0.5))), [loss]);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const curPitch = useRef(0);

  useFrame((_, dt) => {
    if (!headBone.current) return;
    if (playing) time.current += Math.min(dt, 0.05);

    const m = motion(sensor, time.current);
    curPitch.current = THREE.MathUtils.lerp(curPitch.current, m.pitch, 0.14);
    headBone.current.rotation.x = THREE.MathUtils.lerp(headBone.current.rotation.x, restRot.current.x + m.pitch, 0.14);
    headBone.current.rotation.y = THREE.MathUtils.lerp(headBone.current.rotation.y, restRot.current.y + m.yaw, 0.14);
    headBone.current.rotation.z = THREE.MathUtils.lerp(headBone.current.rotation.z, restRot.current.z + m.roll, 0.14);

    // Map current neck pitch (-AMPLITUDE..+AMPLITUDE) across the crown arc
    const toArc = (p: number) => {
      const u = (p + AMPLITUDE) / (2 * AMPLITUDE);
      return ARC_BACK * 0.85 + u * (ARC_FRONT * 0.88 - ARC_BACK * 0.85);
    };
    const activeAngle = toArc(curPitch.current);
    const past = motion(sensor, Math.max(0, time.current - 0.32));
    const tailAngle = toArc(past.pitch);
    const lo = Math.min(activeAngle, tailAngle);
    const hi = Math.max(activeAngle, tailAngle);

    for (let i = 0; i < ARC_N; i++) {
      const dot = dotRefs.current[i];
      if (!dot) continue;
      const a = arcAngles[i];
      const distHead = Math.abs(a - activeAngle);
      const inWake = a >= lo - 0.05 && a <= hi + 0.05;
      const headGlow = Math.exp(-(distHead * distHead) / 0.018);
      const wakeGlow = inWake ? 0.55 * Math.exp(-distHead / 0.35) : 0;
      const intensity = Math.min(1, Math.max(headGlow, wakeGlow));

      dot.scale.setScalar(0.65 + 0.85 * intensity);
      const mat = dot.material as THREE.MeshBasicMaterial;
      tmpColor.copy(colorIdle).lerp(colorActive, intensity);
      mat.color.copy(tmpColor);
      mat.opacity = 0.28 + 0.72 * intensity;
    }
  });

  return (
    <group>
      <group position={[0, -0.72, 0]}>
        <primitive object={scene} />
      </group>
      {/* Sagittal dotted arc concentric with the cervical neck joint */}
      {arcAngles.map((a, i) => (
        <mesh
          key={i}
          ref={(el) => {
            dotRefs.current[i] = el;
          }}
          position={[0, arcCenterY + Math.cos(a) * ARC_R, Math.sin(a) * ARC_R]}
        >
          <sphereGeometry args={[0.013, 12, 12]} />
          <meshBasicMaterial color="#cbd5e1" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

useGLTF.preload("/models/head_airpods.glb");

// Synthetic fallback sensor profile derived from clinical visits when no Talaia recording exists yet.
function syntheticSensorFor(v: Visit): Sensor {
  const total = v.alsfrs_total ?? 36;
  const bulbar = domainScore(v, "bulbar") ?? 9;
  const frac = Math.min(1, Math.max(0, (total / 48) * 0.55 + (bulbar / 12) * 0.45));
  return {
    neck_peak_vel_dps: Math.round(68 + frac * 98),
    neck_smoothness: Math.round((-9.2 + frac * 4.4) * 10) / 10,
    neck_offplane_ratio: Math.round((0.36 - frac * 0.28) * 100) / 100,
    hold_s: Math.round(12 + frac * 26),
  };
}

export default function HeadReplay({ shown, start }: { shown: Visit[]; start: number }) {
  const t = useT();
  const realTests = shown.filter((v) => hasSensor(v.sensor));
  const isSynthetic = realTests.length === 0;
  const tests = isSynthetic
    ? shown.map((v) => ({ ...v, sensor: syntheticSensorFor(v) }))
    : realTests;
  const latest = tests[tests.length - 1];
  // Same neck loss as the body views (regionStates): 2 x the drop in peak speed since the first test.
  const first = tests[0].sensor!.neck_peak_vel_dps!;
  const neckLoss = tests.length > 1 && first > 0 ? Math.max(0, 1 - latest.sensor!.neck_peak_vel_dps! / first) * 2 : 0;
  const month = (v: Visit) => Math.round((v.visit_day - start) / 30.44);

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="Head motion replay from Talaia features">
        <Canvas camera={{ position: [1.85, 0.35, 2.45], fov: 35 }} dpr={[1, 2]}>
          <color attach="background" args={["#f6f6f5"]} />
          <ambientLight intensity={0.55} />
          <directionalLight position={[3, 5, 4]} intensity={1.15} />
          <directionalLight position={[-3, 2, -3]} intensity={0.45} color="#dbe8f8" />
          <Suspense fallback={null}>
            <Environment preset="studio" environmentIntensity={0.38} />
            <HeadWithCrownTrail sensor={latest.sensor!} playing loss={neckLoss} />
            <ContactShadows position={[0, -0.74, 0]} opacity={0.22} scale={2.6} blur={2.4} far={2.2} />
          </Suspense>
          <OrbitControls target={[0, 0.08, 0]} enableZoom={false} enablePan={false} />
        </Canvas>
      </div>
      <div className="three-tests-wrap">
        <table className="three-tests">
          <thead>
            <tr>
              <th />
              <th>{t("thTest")}</th>
              <th>{t("thPeak")}</th>
              <th>{t("thSmooth")}</th>
              <th>{t("thOffPlane")}</th>
            </tr>
          </thead>
          <tbody>
            {tests.map((v) => (
              <tr key={v.visit_day} className={v === latest ? "now" : ""}>
                <td>
                  <i className={v === latest ? "swatch-now" : "swatch-ghost"} />
                </td>
                <td>
                  {fill(t("monthN"), { n: month(v) })}
                </td>
                <td>{Math.round(v.sensor!.neck_peak_vel_dps!)} °/s</td>
                <td>{v.sensor!.neck_smoothness?.toFixed(1) ?? "–"}</td>
                <td>{v.sensor!.neck_offplane_ratio?.toFixed(2) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
