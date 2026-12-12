import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fill, type Key, useT } from "../i18n";
import type { Visit } from "../types";
import { DOMAINS, type Domain, domainScore, hasSensor, lossColor, lost } from "./domains";

type Region = Domain | "neck";

export interface RegionState {
  loss: number | null;
  worse: boolean;
  text: string;
}

export function regionStates(shown: Visit[], t: (key: Key) => string = (k) => k): Record<Region, RegionState> {
  const now = shown[shown.length - 1];
  const before = shown.length > 1 ? shown[shown.length - 2] : null;
  const out = {} as Record<Region, RegionState>;
  for (const d of Object.keys(DOMAINS) as Domain[]) {
    const score = domainScore(now, d);
    const prev = before ? domainScore(before, d) : null;
    out[d] = {
      loss: lost(score),
      worse: score !== null && prev !== null && score < prev,
      text:
        score === null
          ? t("notScored")
          : `${score} / 12${prev !== null && score !== prev ? ` (${fill(t("wasN"), { n: prev })})` : ""}`,
    };
  }
  const tests = shown.filter((v) => hasSensor(v.sensor));
  const first = tests[0]?.sensor?.neck_peak_vel_dps ?? null;
  const latest = hasSensor(now.sensor) ? now.sensor.neck_peak_vel_dps : null;
  out.neck =
    latest === null || first === null
      ? { loss: null, worse: false, text: t("noNeckAtVisit") }
      : {
          loss: Math.max(0, 1 - latest / first) * 2,
          worse: tests.length > 1 && latest < first,
          text: `${fill(t("neckPeak"), { v: Math.round(latest) })} (${tests.length > 1 ? fill(t("firstTestN"), { v: Math.round(first) }) : t("firstTest")})`,
        };
  return out;
}

const LABELS: Record<Region, Key> = {
  bulbar: "domBulbar",
  neck: "domNeck",
  respiratory: "domResp",
  fine: "domFine",
  gross: "domGross",
};

/** Classify a vertex on Blender-baked body_posed.glb (centered at y = -0.90 .. +0.90m). */
function classifyVertex(x: number, y: number): Region | null {
  const ax = Math.abs(x);
  if (y > 0.64) return "bulbar";
  if (y > 0.52 && ax < 0.14) return "neck";
  if (ax > 0.22 && y > -0.15) return "fine";
  if (y >= 0.18 && y <= 0.54 && ax <= 0.22) return "respiratory";
  if (y < 0.06) return "gross";
  return null;
}

function BlenderBodyModel({
  colors,
  hover,
  onHover,
}: {
  colors: Record<Region, THREE.Color>;
  hover: Region | null;
  onHover: (r: Region | null) => void;
}) {
  const { nodes } = useGLTF("/models/body_posed.glb") as unknown as {
    nodes: Record<string, THREE.Mesh>;
  };

  const geometry = useMemo(() => {
    const mesh = Object.values(nodes).find((n) => n.isMesh && n.geometry);
    if (!mesh) return null;
    const g = mesh.geometry.clone();
    g.computeVertexNormals();
    return g;
  }, [nodes]);

  const neutral = useMemo(() => new THREE.Color("#d0d7e2"), []);
  const dim = useMemo(() => new THREE.Color("#b4bcc8"), []);

  useEffect(() => {
    if (!geometry) return;
    const pos = geometry.attributes.position;
    if (!pos) return;
    const tmp = new THREE.Color();
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const reg = classifyVertex(pos.getX(i), pos.getY(i));
      if (reg) {
        tmp.copy(colors[reg]);
        if (hover && hover !== reg) tmp.lerp(dim, 0.6);
      } else {
        tmp.copy(neutral);
      }
      arr[i * 3] = tmp.r;
      arr[i * 3 + 1] = tmp.g;
      arr[i * 3 + 2] = tmp.b;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    geometry.attributes.color.needsUpdate = true;
  }, [geometry, colors, hover, neutral, dim]);

  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current || hover !== null) return;
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.35;
  });

  if (!geometry) return null;

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (!meshRef.current) return;
    const local = meshRef.current.worldToLocal(e.point.clone());
    onHover(classifyVertex(local.x, local.y));
  };

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        geometry={geometry}
        castShadow
        receiveShadow
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
      >
        <meshStandardMaterial vertexColors roughness={0.72} metalness={0.04} side={THREE.DoubleSide} />
      </mesh>
      <ContactShadows position={[0, -0.91, 0]} opacity={0.24} scale={2.6} blur={2.4} far={2.4} />
    </group>
  );
}

useGLTF.preload("/models/body_posed.glb");

export default function BodyMap({ shown }: { shown: Visit[] }) {
  const [hover, setHover] = useState<Region | null>(null);
  const t = useT();
  const states = useMemo(() => regionStates(shown, t), [shown, t]);
  const colors = useMemo(
    () => Object.fromEntries(Object.entries(states).map(([r, s]) => [r, lossColor(s.loss)])) as Record<Region, THREE.Color>,
    [states],
  );

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="3D body coloured by ALSFRS-R domain">
        <Canvas camera={{ position: [0, 0.02, 3.3], fov: 36 }} dpr={[1, 2]}>
          <color attach="background" args={["#f6f6f5"]} />
          <ambientLight intensity={0.55} />
          <directionalLight position={[2.5, 4.5, 4]} intensity={1.2} />
          <directionalLight position={[-3, 2, -3]} intensity={0.5} color="#dbe8f8" />
          <Suspense fallback={null}>
            <Environment preset="studio" environmentIntensity={0.4} />
            <BlenderBodyModel colors={colors} hover={hover} onHover={setHover} />
          </Suspense>
          <OrbitControls
            target={[0, 0, 0]}
            enableZoom={false}
            enablePan={false}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={(2 * Math.PI) / 3}
          />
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
        <span>{t("fullFunction")}</span>
        <i className="ramp" />
        <span>{t("lostFunction")}</span>
        <span className="pulse-note">{t("pulsingNote")}</span>
      </div>
    </div>
  );
}
