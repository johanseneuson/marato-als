import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import type { Group } from "three";
import type { Sensor, Visit } from "../types";
import { hasSensor } from "./domains";

// The sensor sends 4 summary features, not the recording, so the replay is illustrative: a nod whose speed,
// jerkiness and off-plane wobble come from those features. AMPLITUDE is an assumption, not measured.
const AMPLITUDE = (35 * Math.PI) / 180;
const DEG = Math.PI / 180;

export function motion(s: Sensor, t: number) {
  const peak = (s.neck_peak_vel_dps ?? 0) * DEG; // rad/s
  const w = peak / AMPLITUDE; // a sine nod of this amplitude reaches the peak speed
  const jerk = Math.min(1, Math.max(0, (-(s.neck_smoothness ?? -5) - 5) / 4)); // LDLJ -5 smooth … -9 jerky
  const tremor = jerk * 4 * DEG * (Math.sin(t * 33) + 0.6 * Math.sin(t * 51 + 1.3));
  const off = (s.neck_offplane_ratio ?? 0) * AMPLITUDE;
  return {
    pitch: AMPLITUDE * Math.sin(w * t) + tremor,
    yaw: off * Math.sin(0.5 * w * t + 1),
    roll: 0.5 * off * Math.sin(0.7 * w * t + 2),
  };
}

function Head({ sensor, ghost, opacity, playing }: { sensor: Sensor; ghost: boolean; opacity: number; playing: boolean }) {
  const pivot = useRef<Group>(null);
  const time = useRef(0);
  useFrame((_, dt) => {
    if (!pivot.current) return;
    if (playing) time.current += dt;
    const m = motion(sensor, time.current);
    pivot.current.rotation.set(m.pitch, m.yaw, m.roll);
  });
  const material = ghost
    ? <meshStandardMaterial color="#6f93c4" transparent opacity={opacity} depthWrite={false} roughness={0.4} />
    : <meshStandardMaterial color="#e6d3c3" roughness={0.6} />;
  return (
    <group ref={pivot}>
      {/* pivot at the base of the skull */}
      <mesh position={[0, 0.62, 0]} scale={[0.9, 1.08, 1]}><sphereGeometry args={[0.6, 40, 30]} />{material}</mesh>
      <mesh position={[0, 0.5, 0.6]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.09, 0.22, 16]} />{material}</mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.2, 0.74, 0.5]}><sphereGeometry args={[0.055, 12, 10]} />
            {ghost ? material : <meshStandardMaterial color="#2b2b2b" roughness={0.3} />}</mesh>
          <mesh position={[side * 0.55, 0.6, 0]} scale={[0.4, 1, 0.7]}><sphereGeometry args={[0.15, 16, 12]} />{material}</mesh>
          {!ghost && (
            <mesh position={[side * 0.6, 0.48, 0.05]}>
              <capsuleGeometry args={[0.045, 0.14, 6, 12]} />
              <meshStandardMaterial color="#fbfbfb" roughness={0.25} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

export default function HeadReplay({ shown, start }: { shown: Visit[]; start: number }) {
  const [playing, setPlaying] = useState(true);
  const tests = shown.filter((v) => hasSensor(v.sensor));
  const latest = tests[tests.length - 1];
  const ghosts = tests.slice(0, -1);
  const month = (v: Visit) => Math.round((v.visit_day - start) / 30.44);

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="Head motion replay from NeckSense features">
        {latest ? (
          <Canvas camera={{ position: [2.6, 0.9, 3.0], fov: 35 }} dpr={[1, 2]}>
            <ambientLight intensity={0.8} />
            <directionalLight position={[3, 4, 5]} intensity={1.5} />
            <group position={[0, -0.6, 0]}>
              <mesh position={[0, -0.25, 0]}><cylinderGeometry args={[0.24, 0.3, 0.5, 24]} />
                <meshStandardMaterial color="#d8c4b3" roughness={0.7} /></mesh>
              {ghosts.map((v, i) => (
                <Head key={v.visit_day} sensor={v.sensor!} ghost playing={playing} opacity={0.12 + (0.16 * (i + 1)) / ghosts.length} />
              ))}
              <Head sensor={latest.sensor!} ghost={false} opacity={1} playing={playing} />
            </group>
            <OrbitControls enableZoom={false} enablePan={false} />
          </Canvas>
        ) : (
          <p className="muted three-empty">No neck test up to this visit. Run the NeckSense test to add one.</p>
        )}
      </div>
      {latest && (
        <>
          <table className="three-tests">
            <thead><tr><th></th><th>Test</th><th>Peak speed</th><th>Smoothness</th><th>Off-plane</th></tr></thead>
            <tbody>
              {tests.map((v) => (
                <tr key={v.visit_day} className={v === latest ? "now" : ""}>
                  <td><i className={v === latest ? "swatch-now" : "swatch-ghost"} /></td>
                  <td>month {month(v)}{v === latest ? " (solid)" : " (ghost)"}</td>
                  <td>{Math.round(v.sensor!.neck_peak_vel_dps!)} °/s</td>
                  <td>{v.sensor!.neck_smoothness?.toFixed(1) ?? "–"}</td>
                  <td>{v.sensor!.neck_offplane_ratio?.toFixed(2) ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">
            <button className="link" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>{" "}
            Illustrative replay built from the test's summary features (speed, smoothness, off-plane ratio), not the raw
            recording; nod range fixed at 35° [assumed].
          </p>
        </>
      )}
    </div>
  );
}
