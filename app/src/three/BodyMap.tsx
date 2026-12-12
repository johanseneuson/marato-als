import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import type { Color, Mesh, MeshStandardMaterial } from "three";
import { fill, type Key, useT } from "../i18n";
import type { Visit } from "../types";
import { DOMAINS, type Domain, domainScore, hasSensor, lossColor, lost } from "./domains";

type Region = Domain | "neck";
type Shape = { region: Region | null; kind: "sphere" | "capsule"; size: [number, number]; pos: [number, number, number]; rot?: number };

// A simple figure from primitives, about 3.4 units tall. region null = not tied to a score.
const SHAPES: Shape[] = [
  { region: "bulbar", kind: "sphere", size: [0.3, 0], pos: [0, 3.02, 0] },
  { region: "neck", kind: "capsule", size: [0.11, 0.16], pos: [0, 2.64, 0] },
  { region: "respiratory", kind: "capsule", size: [0.36, 0.5], pos: [0, 2.08, 0] },
  { region: null, kind: "capsule", size: [0.3, 0.3], pos: [0, 1.42, 0] },
  { region: "fine", kind: "capsule", size: [0.1, 0.48], pos: [-0.47, 2.06, 0], rot: -0.14 },
  { region: "fine", kind: "capsule", size: [0.09, 0.44], pos: [-0.55, 1.42, 0], rot: -0.05 },
  { region: "fine", kind: "sphere", size: [0.1, 0], pos: [-0.57, 1.05, 0] },
  { region: "fine", kind: "capsule", size: [0.1, 0.48], pos: [0.47, 2.06, 0], rot: 0.14 },
  { region: "fine", kind: "capsule", size: [0.09, 0.44], pos: [0.55, 1.42, 0], rot: 0.05 },
  { region: "fine", kind: "sphere", size: [0.1, 0], pos: [0.57, 1.05, 0] },
  { region: "gross", kind: "capsule", size: [0.13, 0.62], pos: [-0.19, 0.82, 0] },
  { region: "gross", kind: "capsule", size: [0.13, 0.62], pos: [0.19, 0.82, 0] },
  { region: "gross", kind: "capsule", size: [0.11, 0.56], pos: [-0.2, 0.1, 0] },
  { region: "gross", kind: "capsule", size: [0.11, 0.56], pos: [0.2, 0.1, 0] },
];

function Part({ shape, color, worse, hovered, onHover }: {
  shape: Shape; color: Color; worse: boolean; hovered: boolean; onHover: (r: Region | null) => void;
}) {
  const mesh = useRef<Mesh>(null);
  useFrame(({ clock }, dt) => {
    const m = mesh.current?.material as MeshStandardMaterial | undefined;
    if (!m) return;
    m.color.lerp(color, Math.min(1, dt * 4)); // ease into the new visit's colour
    const pulse = worse ? 0.18 + 0.18 * Math.sin(clock.elapsedTime * 4) : 0;
    m.emissive.copy(m.color).multiplyScalar(hovered ? 0.35 : pulse);
  });
  const [a, b] = shape.size;
  return (
    <mesh ref={mesh} position={shape.pos} rotation={[0, 0, shape.rot ?? 0]}
      onPointerOver={(e) => (e.stopPropagation(), shape.region && onHover(shape.region))}
      onPointerOut={() => onHover(null)}>
      {shape.kind === "sphere" ? <sphereGeometry args={[a, 32, 24]} /> : <capsuleGeometry args={[a, b, 8, 20]} />}
      <meshStandardMaterial roughness={0.55} metalness={0.05} color="#cdd9e6" />
    </mesh>
  );
}

export interface RegionState { loss: number | null; worse: boolean; text: string }

export function regionStates(shown: Visit[], t: (key: Key) => string = (k) => k): Record<Region, RegionState> {
  const now = shown[shown.length - 1];
  const before = shown.length > 1 ? shown[shown.length - 2] : null;
  const out = {} as Record<Region, RegionState>;
  for (const d of Object.keys(DOMAINS) as Domain[]) {
    const score = domainScore(now, d);
    const prev = before ? domainScore(before, d) : null;
    out[d] = { loss: lost(score), worse: score !== null && prev !== null && score < prev,
      text: score === null ? t("notScored") : `${score} / 12${prev !== null && score !== prev ? ` (${fill(t("wasN"), { n: prev })})` : ""}` };
  }
  // Neck: no ALSFRS-R item; coloured by peak speed of the latest neck test against the patient's first one.
  const tests = shown.filter((v) => hasSensor(v.sensor));
  const first = tests[0]?.sensor?.neck_peak_vel_dps ?? null;
  const latest = hasSensor(now.sensor) ? now.sensor.neck_peak_vel_dps : null;
  out.neck = latest === null || first === null
    ? { loss: null, worse: false, text: t("noNeckAtVisit") }
    : { loss: Math.max(0, 1 - latest / first) * 2, worse: tests.length > 1 && latest < first,
        text: `${fill(t("neckPeak"), { v: Math.round(latest) })} (${tests.length > 1 ? fill(t("firstTestN"), { v: Math.round(first) }) : t("firstTest")})` };
  return out;
}

const LABELS: Record<Region, Key> = { bulbar: "domBulbar", fine: "domFine", gross: "domGross", respiratory: "domResp",
  neck: "domNeck" };

export default function BodyMap({ shown }: { shown: Visit[] }) {
  const [hover, setHover] = useState<Region | null>(null);
  const t = useT();
  const states = useMemo(() => regionStates(shown, t), [shown, t]);
  const colors = useMemo(() => Object.fromEntries(
    Object.entries(states).map(([r, s]) => [r, lossColor(s.loss)])) as Record<Region, Color>, [states]);
  const neutral = useMemo(() => lossColor(0), []);

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="3D body coloured by ALSFRS-R domain">
        <Canvas camera={{ position: [0, 1.7, 5.6], fov: 38 }} dpr={[1, 2]}>
          <ambientLight intensity={0.75} />
          <directionalLight position={[3, 5, 4]} intensity={1.6} />
          <directionalLight position={[-4, 2, -3]} intensity={0.5} />
          <group position={[0, -1.6, 0]}>
            {SHAPES.map((s, i) => (
              <Part key={i} shape={s} color={s.region ? colors[s.region] : neutral}
                worse={!!s.region && states[s.region].worse} hovered={!!s.region && s.region === hover} onHover={setHover} />
            ))}
          </group>
          <OrbitControls enableZoom={false} enablePan={false} autoRotate={hover === null} autoRotateSpeed={0.8}
            minPolarAngle={Math.PI / 3} maxPolarAngle={(2 * Math.PI) / 3} />
        </Canvas>
      </div>
      <ul className="three-legend">
        {(Object.keys(LABELS) as Region[]).map((r) => (
          <li key={r} className={r === hover ? "on" : ""} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: `#${colors[r].getHexString()}` }} />
            <span>{t(LABELS[r])}</span>
            <strong className={states[r].worse ? "sooner" : ""}>{states[r].text}</strong>
          </li>
        ))}
      </ul>
      <div className="three-scale small muted">
        <span>{t("fullFunction")}</span><i className="ramp" /><span>{t("lostFunction")}</span>
        <span className="pulse-note">{t("pulsingNote")}</span>
      </div>
    </div>
  );
}
