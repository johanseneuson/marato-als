import { ContactShadows, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type Key, useT } from "../i18n";
import type { Visit } from "../types";
import { regionStates } from "./BodyMap";
import { lossColor } from "./domains";

// Whole-body view, no organs: MakeHuman base mesh (CC0), built by tools/blender/build_body.py.
// COLOR_0 holds soft region weights: R = arms (fine motor), G = legs (gross motor), B = neck (neck test).
const REGIONS = ["neck", "fine", "gross"] as const;
type BodyRegion = (typeof REGIONS)[number];
const CHANNEL: Record<BodyRegion, number> = { fine: 0, gross: 1, neck: 2 };
const LABELS: Record<BodyRegion, Key> = { neck: "domNeck", fine: "domFine", gross: "domGross" };
const SKIN = new THREE.Color("#d9d4cf");

function Body({
  colors,
  hover,
  onHover,
}: {
  colors: Record<BodyRegion, THREE.Color>;
  hover: BodyRegion | null;
  onHover: (r: BodyRegion | null) => void;
}) {
  const { nodes } = useGLTF("/models/human_body.glb") as unknown as { nodes: Record<string, THREE.Mesh> };
  const { geo, weights } = useMemo(() => {
    const geometry = nodes.Skin.geometry;
    const src = geometry.getAttribute("color");
    const n = src.count;
    const w = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      w[i * 3] = src.getX(i);
      w[i * 3 + 1] = src.getY(i);
      w[i * 3 + 2] = src.getZ(i);
    }
    const g = geometry.clone();
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return { geo: g, weights: w };
  }, [nodes]);

  useEffect(() => {
    const out = geo.getAttribute("color") as THREE.BufferAttribute;
    const tint: THREE.Color[] = [];
    for (const r of REGIONS) {
      const c = colors[r].clone().lerp(SKIN, hover === r ? 0 : 0.12);
      tint[CHANNEL[r]] = hover !== null && hover !== r ? c.lerp(SKIN, 0.75) : c;
    }
    const c = new THREE.Color();
    for (let i = 0; i < out.count; i++) {
      c.copy(SKIN);
      for (let k = 0; k < 3; k++) {
        const w = weights[i * 3 + k];
        if (w > 0) c.lerp(tint[k], w);
      }
      out.setXYZ(i, c.r, c.g, c.b);
    }
    out.needsUpdate = true;
  }, [geo, weights, colors, hover]);

  const regionAt = (face: THREE.Face | null | undefined): BodyRegion | null => {
    if (!face) return null;
    for (const r of REGIONS) if (weights[face.a * 3 + CHANNEL[r]] > 0.5) return r;
    return null;
  };

  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current || hover !== null) return;
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.32) * 0.38;
  });

  return (
    <group ref={groupRef}>
      <mesh
        geometry={geo}
        position={[0, -0.875, 0]}
        onPointerMove={(e) => {
          e.stopPropagation();
          const r = regionAt(e.face);
          if (r !== hover) onHover(r);
        }}
        onPointerOut={() => onHover(null)}
      >
        <meshStandardMaterial vertexColors roughness={0.62} metalness={0} />
      </mesh>
    </group>
  );
}

useGLTF.preload("/models/human_body.glb");

export default function BodyFull({ shown }: { shown: Visit[] }) {
  const [hover, setHover] = useState<BodyRegion | null>(null);
  const t = useT();
  const states = useMemo(() => regionStates(shown, t), [shown, t]);
  const colors = useMemo(
    () => Object.fromEntries(REGIONS.map((r) => [r, lossColor(states[r].loss)])) as Record<BodyRegion, THREE.Color>,
    [states],
  );

  return (
    <div className="three-panel">
      <div className="three-canvas" aria-label="3D full body: arms, legs and neck coloured by ALSFRS-R domain">
        <Canvas camera={{ position: [0.3, 0.08, 2.55], fov: 36 }} dpr={[1, 2]}>
          <color attach="background" args={["#f6f6f5"]} />
          <ambientLight intensity={0.55} />
          <directionalLight position={[2.5, 4.5, 4]} intensity={1.3} />
          <directionalLight position={[-3, 2, -3]} intensity={0.55} color="#dbe8f8" />
          <Suspense fallback={null}>
            <Environment preset="studio" environmentIntensity={0.35} />
            <Body colors={colors} hover={hover} onHover={setHover} />
          </Suspense>
          <ContactShadows position={[0, -0.875, 0]} opacity={0.25} scale={1.6} blur={2.4} far={1.2} />
          <OrbitControls
            target={[0, 0, 0]}
            enableZoom
            minDistance={1.2}
            maxDistance={4}
            enablePan={false}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={(2 * Math.PI) / 3}
          />
        </Canvas>
      </div>
      <ul className="three-legend">
        {REGIONS.map((r) => (
          <li key={r} className={r === hover ? "on" : ""} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: `#${colors[r].getHexString()}` }} />
            <span>{t(LABELS[r])}</span>
            <strong className={states[r].worse ? "sooner" : ""}>{states[r].text}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
