import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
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

function OrganMesh({
  geometry,
  region,
  color,
  worse,
  hovered,
  dimmed,
  transparent = false,
  opacity = 1,
  onHover,
}: {
  geometry: THREE.BufferGeometry;
  region: Region;
  color: THREE.Color;
  worse: boolean;
  hovered: boolean;
  dimmed: boolean;
  transparent?: boolean;
  opacity?: number;
  onHover: (r: Region | null) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);
  const dimColor = useMemo(() => new THREE.Color("#b8c0cc"), []);

  useFrame(({ clock }, dt) => {
    const m = meshRef.current?.material as THREE.MeshStandardMaterial | undefined;
    if (!m) return;
    targetColor.copy(color);
    if (dimmed) targetColor.lerp(dimColor, 0.65);
    m.color.lerp(targetColor, Math.min(1, dt * 6));
    const pulse = worse ? 0.14 + 0.1 * Math.sin(clock.elapsedTime * 3.2) : 0;
    m.emissive.copy(m.color).multiplyScalar(hovered ? 0.28 : pulse);

    if (region === "respiratory" && meshRef.current) {
      const s = 1 + 0.018 * Math.sin(clock.elapsedTime * 1.6);
      meshRef.current.scale.set(s, s, s);
    }
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(region);
      }}
      onPointerOut={() => onHover(null)}
    >
      <meshStandardMaterial
        color={color}
        roughness={0.5}
        metalness={0.03}
        transparent={transparent}
        opacity={opacity}
        depthWrite={!transparent}
      />
    </mesh>
  );
}

/** Bone-free Z-Anatomy / BodyParts3D respiratory & digestive organs + optional muscle layer (CC BY-SA 4.0). */
function OrgansModel({
  colors,
  states,
  hover,
  showMuscles,
  onHover,
}: {
  colors: Record<Region, THREE.Color>;
  states: Record<Region, RegionState>;
  hover: Region | null;
  showMuscles: boolean;
  onHover: (r: Region | null) => void;
}) {
  const { nodes } = useGLTF("/models/anatomy_body.glb") as unknown as {
    nodes: Record<string, THREE.Mesh>;
  };

  const parts = useMemo(() => {
    const find = (name: string) => (nodes[name]?.isMesh ? nodes[name].geometry : null);
    return {
      bulbar: find("Region_bulbar"),
      respiratory: find("Region_respiratory"),
      neck: find("Region_neck"),
      muscles: find("Region_muscles"),
    };
  }, [nodes]);

  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current || hover !== null) return;
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.32) * 0.38;
  });

  return (
    <group ref={groupRef}>
      {/* Digestive / swallowing tract (tongue, palate, pharynx, oesophagus, stomach) */}
      {parts.bulbar && (
        <OrganMesh
          geometry={parts.bulbar}
          region="bulbar"
          color={colors.bulbar}
          worse={states.bulbar.worse}
          hovered={hover === "bulbar"}
          dimmed={hover !== null && hover !== "bulbar"}
          onHover={onHover}
        />
      )}
      {/* Respiratory tract (trachea rings, bronchi, all 5 lung lobes) */}
      {parts.respiratory && (
        <OrganMesh
          geometry={parts.respiratory}
          region="respiratory"
          color={colors.respiratory}
          worse={states.respiratory.worse}
          hovered={hover === "respiratory"}
          dimmed={hover !== null && hover !== "respiratory"}
          onHover={onHover}
        />
      )}
      {/* Optional muscle layer: diaphragm dome, intercostals, pharyngeal constrictors & neck muscles */}
      {showMuscles && parts.neck && (
        <OrganMesh
          geometry={parts.neck}
          region="neck"
          color={colors.neck}
          worse={states.neck.worse}
          hovered={hover === "neck"}
          dimmed={hover !== null && hover !== "neck"}
          transparent
          opacity={0.48}
          onHover={onHover}
        />
      )}
      {showMuscles && parts.muscles && (
        <mesh geometry={parts.muscles}>
          <meshStandardMaterial
            color="#c47a72"
            roughness={0.62}
            metalness={0.02}
            transparent
            opacity={0.34}
            depthWrite={false}
          />
        </mesh>
      )}
      <ContactShadows position={[0, -0.62, 0]} opacity={0.2} scale={1.8} blur={2.4} far={1.8} />
    </group>
  );
}

useGLTF.preload("/models/anatomy_body.glb");

export default function BodyMap({ shown }: { shown: Visit[] }) {
  const [hover, setHover] = useState<Region | null>(null);
  const [showMuscles, setShowMuscles] = useState(false);
  const t = useT();
  const states = useMemo(() => regionStates(shown, t), [shown, t]);
  const colors = useMemo(
    () => Object.fromEntries(Object.entries(states).map(([r, s]) => [r, lossColor(s.loss)])) as Record<Region, THREE.Color>,
    [states],
  );

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="3D digestive and respiratory organs coloured by ALSFRS-R domain">
        <Canvas camera={{ position: [0.22, 0.04, 1.85], fov: 36 }} dpr={[1, 2]}>
          <color attach="background" args={["#f6f6f5"]} />
          <ambientLight intensity={0.6} />
          <directionalLight position={[2.5, 4.5, 4]} intensity={1.25} />
          <directionalLight position={[-3, 2, -3]} intensity={0.55} color="#dbe8f8" />
          <Suspense fallback={null}>
            <Environment preset="studio" environmentIntensity={0.4} />
            <OrgansModel
              colors={colors}
              states={states}
              hover={hover}
              showMuscles={showMuscles}
              onHover={setHover}
            />
          </Suspense>
          <OrbitControls
            target={[0, 0, 0]}
            enableZoom
            minDistance={1.0}
            maxDistance={2.6}
            enablePan={false}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={(2 * Math.PI) / 3}
          />
        </Canvas>
        <div className="three-mode" role="group" aria-label="Anatomy layer">
          <button type="button" className={!showMuscles ? "on" : ""} onClick={() => setShowMuscles(false)}>
            Organs
          </button>
          <button type="button" className={showMuscles ? "on" : ""} onClick={() => setShowMuscles(true)}>
            + Muscles
          </button>
        </div>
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
      <p className="small muted" style={{ margin: 0 }}>
        Anatomy meshes: Z-Anatomy / BodyParts3D (CC BY-SA 4.0).
      </p>
    </div>
  );
}
