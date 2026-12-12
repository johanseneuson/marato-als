import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// A motor neuron as ~20k static points: soma, branching dendrites, a long myelinated axon (segments with gaps
// at the nodes) and a terminal arbor with bouton clusters, plus faint dust for depth. The point count never
// changes: "loss of function" only lowers each point's brightness, distal points first.

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Cloud { pos: Float32Array; life: Float32Array; along: Float32Array; size: Float32Array; tone: Float32Array; count: number }

function buildNeuron(): Cloud {
  const r = rng(20261213);
  const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const P: number[] = [], L: number[] = [], A: number[] = [], S: number[] = [], T: number[] = [];
  const push = (x: number, y: number, z: number, along: number, size: number, tone: number, lifeBias = 0) => {
    P.push(x, y, z); A.push(along); S.push(size); T.push(tone);
    // Death order: random, biased so distal points (along -> 1) dim first ("dying back"); soma last.
    L.push(Math.min(1, Math.max(0, r() * 0.62 + (1 - along) * 0.38 + lifeBias)));
  };
  const soma = new THREE.Vector3(1.6, 0.9, 0);

  // Soma: a lumpy ellipsoid shell plus some interior.
  for (let i = 0; i < 2600; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const shell = r() < 0.8 ? 1 : Math.cbrt(r());
    const lump = 1 + 0.12 * Math.sin(th * 3 + u * 4);
    const rad = 0.52 * shell * lump;
    push(soma.x + s * Math.cos(th) * rad * 1.15, soma.y + u * rad * 0.95, soma.z + s * Math.sin(th) * rad, 0, 1.15, 1, 0.25);
  }

  // A branch is a jittered random walk that thins and splits.
  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, radius: number, along0: number, alongSpan: number, depth: number) => {
    const steps = Math.max(8, Math.round(len * 46));
    const p = start.clone(), d = dir.clone().normalize();
    for (let i = 0; i < steps; i++) {
      d.add(new THREE.Vector3(gauss() * 0.09, gauss() * 0.09, gauss() * 0.06)).normalize();
      p.addScaledVector(d, len / steps);
      const k = i / steps, rad = radius * (1 - 0.7 * k);
      const along = along0 + alongSpan * k;
      const n = 3 + Math.round(rad * 40);
      for (let j = 0; j < n; j++) push(p.x + gauss() * rad, p.y + gauss() * rad, p.z + gauss() * rad, along, 0.8 + rad * 3, 0.65);
      if (depth > 0 && i > steps * 0.35 && r() < 0.045) {
        const nd = d.clone().add(new THREE.Vector3(gauss(), gauss(), gauss() * 0.6).multiplyScalar(0.9));
        branch(p, nd, len * (0.35 + r() * 0.3), rad * 0.8, along, alongSpan * 0.5, depth - 1);
      }
    }
  };

  // Dendrites: mostly upward and sideways from the soma.
  const dendriteDirs = [[0.2, 1, 0.1], [1, 0.7, -0.3], [1, -0.1, 0.4], [-0.6, 1, 0.3], [0.5, 0.9, 0.8], [1.1, 0.25, -0.6], [-0.2, 0.7, -0.9], [0.9, -0.6, 0.2]];
  for (const [x, y, z] of dendriteDirs) {
    const dir = new THREE.Vector3(x, y, z).normalize();
    branch(soma.clone().addScaledVector(dir, 0.45), dir, 1.6 + r() * 1.1, 0.075, 0.02, 0.25, 3);
  }

  // Axon: from the soma's base, a long S-curve down and to the right (clear of the headline), myelin segments with node gaps.
  const curve = new THREE.CatmullRomCurve3([
    soma.clone().add(new THREE.Vector3(-0.1, -0.52, 0)),
    new THREE.Vector3(1.3, -1.3, 0.2), new THREE.Vector3(0.9, -2.1, -0.2), new THREE.Vector3(1.5, -2.9, 0.1),
    new THREE.Vector3(2.4, -3.3, 0), new THREE.Vector3(3.1, -3.7, 0.2),
  ]);
  const axonPts = 6200;
  for (let i = 0; i < axonPts; i++) {
    const t = r();
    const seg = (t * 26) % 1; // 26 internodes
    if (t > 0.06 && seg > 0.93) continue; // node of Ranvier: a gap
    const c = curve.getPoint(t), tan = curve.getTangent(t);
    const nrm = new THREE.Vector3(-tan.y, tan.x, 0).normalize(), bin = new THREE.Vector3().crossVectors(tan, nrm);
    const sheath = t > 0.06 ? 0.075 * Math.sin(Math.PI * Math.min(1, seg / 0.93)) ** 0.4 : 0.05;
    const a = r() * Math.PI * 2, rr = sheath * (0.85 + r() * 0.3);
    push(c.x + nrm.x * Math.cos(a) * rr + bin.x * Math.sin(a) * rr, c.y + nrm.y * Math.cos(a) * rr + bin.y * Math.sin(a) * rr,
      c.z + bin.z * Math.sin(a) * rr, 0.3 + 0.55 * t, 0.85, 0.85);
  }

  // Terminal arbor: short branches, each ending in a bouton cluster (where the nerve meets the muscle).
  const end = curve.getPoint(1), endDir = curve.getTangent(1);
  for (let b = 0; b < 11; b++) {
    const dir = endDir.clone().add(new THREE.Vector3(gauss() * 0.9, gauss() * 0.9, gauss() * 0.7)).normalize();
    const p = end.clone(), steps = 26 + Math.round(r() * 20);
    for (let i = 0; i < steps; i++) {
      dir.add(new THREE.Vector3(gauss() * 0.12, gauss() * 0.12, gauss() * 0.1)).normalize();
      p.addScaledVector(dir, 0.028);
      for (let j = 0; j < 4; j++) push(p.x + gauss() * 0.012, p.y + gauss() * 0.012, p.z + gauss() * 0.012, 0.86 + 0.1 * (i / steps), 0.7, 0.8);
    }
    for (let j = 0; j < 150; j++) push(p.x + gauss() * 0.06, p.y + gauss() * 0.05, p.z + gauss() * 0.06, 1, 1.0, 1);
  }

  // Dust: faint out-of-focus points for depth. Never dims (along -1 marks them).
  for (let i = 0; i < 2200; i++) {
    P.push((r() - 0.5) * 16, (r() - 0.5) * 10, -2 - r() * 6); L.push(1); A.push(-1); S.push(0.6 + r() * 1.4); T.push(0);
  }

  return { pos: new Float32Array(P), life: new Float32Array(L), along: new Float32Array(A), size: new Float32Array(S), tone: new Float32Array(T), count: P.length / 3 };
}

const vert = /* glsl */ `
  attribute float aLife; attribute float aAlong; attribute float aSize; attribute float aTone;
  uniform float uProgress; uniform float uTime; uniform float uPulse; uniform float uPx; uniform float uPeriod;
  varying float vAlpha; varying float vTone;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float alive = smoothstep(uProgress - 0.06, uProgress + 0.06, aLife);
    float a = mix(0.075, 1.0, alive);
    // Signal pulses travel from soma (along 0) to the terminals (along 1); dead points don't carry them.
    float pos = fract(uTime / uPeriod) * 1.4 - 0.2;
    float pulse = exp(-pow((aAlong - pos) * 11.0, 2.0)) * uPulse * alive * step(0.0, aAlong);
    if (aAlong < 0.0) a = 0.22;
    vAlpha = a * (0.55 + 0.45 * aTone) + pulse * 0.9;
    vTone = aTone + pulse;
    gl_PointSize = aSize * uPx * (34.0 / -mv.z) * (1.0 + pulse * 0.8);
  }
`;
const frag = /* glsl */ `
  varying float vAlpha; varying float vTone;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float disc = smoothstep(0.5, 0.15, d);
    vec3 cool = vec3(0.70, 0.79, 0.92);
    vec3 warm = vec3(0.96, 0.95, 0.90);
    gl_FragColor = vec4(mix(cool, warm, clamp(vTone, 0.0, 1.0)), disc * vAlpha * 0.55);
  }
`;

export interface CloudDrive {
  /** 0..1, how far function has been lost (driven by time or scroll by the caller). */
  progress: { current: number };
  pointer: { current: [number, number] };
  pulse: number;
  period: number;
}

function Points({ drive, still }: { drive: CloudDrive; still: boolean }) {
  const cloud = useMemo(buildNeuron, []);
  const group = useRef<THREE.Group>(null);
  const { size, gl, invalidate } = useThree();
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uProgress: { value: drive.progress.current }, uTime: { value: 0 }, uPulse: { value: drive.pulse }, uPx: { value: 1 }, uPeriod: { value: drive.period } },
  }), [drive]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(cloud.pos, 3));
    g.setAttribute("aLife", new THREE.BufferAttribute(cloud.life, 1));
    g.setAttribute("aAlong", new THREE.BufferAttribute(cloud.along, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(cloud.size, 1));
    g.setAttribute("aTone", new THREE.BufferAttribute(cloud.tone, 1));
    return g;
  }, [cloud]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  // Frame the neuron: right of the headline on wide screens, above it on narrow ones.
  const aspect = size.width / Math.max(1, size.height);
  // Narrow screens give the canvas its own box above the text (see landing.css), so centre it there.
  const wide = aspect > 1.25;
  const scale = wide ? Math.min(1.08, 0.62 + aspect * 0.22) : Math.min(0.7, 0.36 + aspect * 0.3);
  const offset: [number, number, number] = wide ? [1.7 + (aspect - 1.6) * 1.6, 0.5, 0] : [-0.45, 0.35, 0];
  useEffect(() => { invalidate(); }, [size, invalidate]);

  useFrame((state) => {
    const u = mat.uniforms;
    u.uPx.value = gl.getPixelRatio() * (size.height / 900);
    u.uProgress.value = drive.progress.current;
    u.uTime.value = still ? 0 : state.clock.elapsedTime;
    u.uPulse.value = still ? 0 : drive.pulse;
    const g = group.current;
    if (g) {
      // Pointer parallax, at most 2 degrees.
      const [px, py] = drive.pointer.current;
      const max = (2 * Math.PI) / 180;
      g.rotation.y += (px * max - g.rotation.y) * 0.06;
      g.rotation.x += (-py * max * 0.75 - g.rotation.x) * 0.06;
    }
  });

  return (
    <group ref={group} position={offset} scale={scale} rotation={[0, 0, -0.08]}>
      <points geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/** The hero canvas. `run=false` freezes it (offscreen, paused); `still` renders one static frame. */
export default function NeuronCloud({ drive, run, still, label }: { drive: CloudDrive; run: boolean; still: boolean; label: string }) {
  return (
    <Canvas className="lp-cloud" role="img" aria-label={label}
      dpr={[1, 1.5]} frameloop={still ? "demand" : run ? "always" : "never"}
      camera={{ position: [0, 0, 11], fov: 36 }}
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}>
      <Points drive={drive} still={still} />
    </Canvas>
  );
}
