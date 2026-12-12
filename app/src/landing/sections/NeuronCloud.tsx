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

interface Cloud { pos: Float32Array; life: Float32Array; along: Float32Array; size: Float32Array; tone: Float32Array; kind: Float32Array; count: number }

function buildNeuron(): Cloud {
  const r = rng(20261213);
  const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const P: number[] = [], L: number[] = [], A: number[] = [], S: number[] = [], T: number[] = [], K: number[] = [];
  let kind = 0; // 0 soma and nucleus, 1 dendrite, 2 axon, 3 terminal branch, 4 bouton, -1 dust
  const push = (x: number, y: number, z: number, along: number, size: number, tone: number, lifeBias = 0) => {
    P.push(x, y, z); A.push(along); S.push(size); T.push(tone); K.push(kind);
    // Death order: random, biased so distal points (along -> 1) dim first ("dying back"); soma last.
    L.push(Math.min(1, Math.max(0, r() * 0.62 + (1 - along) * 0.38 + lifeBias)));
  };
  const soma = new THREE.Vector3(1.6, 0.9, 0);
  const axonDir = new THREE.Vector3(-0.1, -1, 0).normalize();

  // Dendrites leave the soma mostly upward and sideways; the axon hillock points down.
  const dendriteDirs = [[0.2, 1, 0.1], [1, 0.7, -0.3], [1, -0.1, 0.4], [-0.6, 1, 0.3], [0.5, 0.9, 0.8], [1.1, 0.25, -0.6], [-0.2, 0.7, -0.9], [0.9, -0.6, 0.2], [-0.9, 0.2, -0.4]]
    .map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
  const cones = [...dendriteDirs, axonDir];

  // An orthonormal frame around a direction, for sampling rings on tubes.
  const frame = (d: THREE.Vector3) => {
    const up = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const n = new THREE.Vector3().crossVectors(d, up).normalize();
    return [n, new THREE.Vector3().crossVectors(d, n).normalize()] as const;
  };

  // Soma: a multipolar body. A crisp membrane shell drawn out into tapering cones where each process leaves,
  // a faint cytoplasm, then a nucleus (its own envelope) with a bright nucleolus.
  const SOMA_R = 0.5;
  const somaRadius = (dir: THREE.Vector3) => {
    let pull = 0;
    for (const c of cones) pull = Math.max(pull, Math.pow(Math.max(0, dir.dot(c)), 7));
    return SOMA_R * (1 + 0.55 * pull) * (1 + 0.05 * Math.sin(dir.x * 9 + dir.y * 7));
  };
  const randDir = () => { const u = r() * 2 - 1, th = r() * Math.PI * 2, q = Math.sqrt(1 - u * u); return new THREE.Vector3(q * Math.cos(th), u, q * Math.sin(th)); };
  for (let i = 0; i < 950; i++) {
    const dir = randDir(), rad = somaRadius(dir) * (1 + gauss() * 0.01);
    push(soma.x + dir.x * rad * 1.08, soma.y + dir.y * rad, soma.z + dir.z * rad * 0.9, 0, 1.05, 0.85, 0.3);
  }
  const nucleus = soma.clone().add(new THREE.Vector3(0.07, 0.06, 0.12));
  for (let i = 0; i < 260; i++) { // nuclear envelope
    const dir = randDir(), rad = 0.205 * (1 + gauss() * 0.01);
    push(nucleus.x + dir.x * rad, nucleus.y + dir.y * rad * 0.94, nucleus.z + dir.z * rad, 0, 0.8, 0.85, 0.45);
  }
  const nucleolus = nucleus.clone().add(new THREE.Vector3(0.05, -0.03, 0.04));
  for (let i = 0; i < 60; i++) push(nucleolus.x + gauss() * 0.025, nucleolus.y + gauss() * 0.025, nucleolus.z + gauss() * 0.025, 0, 1.3, 1, 0.55);

  // Clean branching tubes (no noisy micro-spines).
  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, radius: number, along0: number, alongSpan: number, depth: number) => {
    const steps = Math.max(8, Math.round(len * 36));
    const p = start.clone(), d = dir.clone().normalize();
    for (let i = 0; i < steps; i++) {
      d.add(new THREE.Vector3(gauss() * 0.04, gauss() * 0.04, gauss() * 0.025)).normalize();
      p.addScaledVector(d, len / steps);
      const k = i / steps, rad = Math.max(0.008, radius * (1 - 0.74 * k));
      const along = along0 + alongSpan * k;
      const [n1, n2] = frame(d);
      const n = 1 + Math.round(rad * 28);
      for (let j = 0; j < n; j++) {
        const a = r() * Math.PI * 2, rr = rad * (0.94 + r() * 0.12);
        push(p.x + (n1.x * Math.cos(a) + n2.x * Math.sin(a)) * rr, p.y + (n1.y * Math.cos(a) + n2.y * Math.sin(a)) * rr,
          p.z + (n1.z * Math.cos(a) + n2.z * Math.sin(a)) * rr, along, 0.75 + rad * 4.5, 0.72);
      }
      if (depth > 0 && i > steps * 0.35 && r() < 0.055) {
        const nd = d.clone().add(new THREE.Vector3(gauss(), gauss(), gauss() * 0.6).multiplyScalar(0.8));
        branch(p, nd, len * (0.42 + r() * 0.28), rad * 0.85, along, alongSpan * 0.6, depth - 1);
      }
    }
  };

  kind = 1;
  for (const dir of dendriteDirs.slice(0, 7)) {
    branch(soma.clone().addScaledVector(dir, SOMA_R * 1.2), dir, (1.2 + r() * 0.7) * (dir.y > 0.6 ? 0.78 : 1), 0.048, 0.02, 0.3, 2);
  }

  // Axon: from the soma's base, a clean S-curve down and to the right, myelin segments with node gaps.
  const curve = new THREE.CatmullRomCurve3([
    soma.clone().addScaledVector(axonDir, SOMA_R * 1.3),
    new THREE.Vector3(1.3, -1.3, 0.2), new THREE.Vector3(0.9, -2.1, -0.2), new THREE.Vector3(1.5, -2.9, 0.1),
    new THREE.Vector3(2.4, -3.3, 0), new THREE.Vector3(3.1, -3.7, 0.2),
  ]);
  kind = 2;
  const axonPts = 2400;
  for (let i = 0; i < axonPts; i++) {
    const t = r();
    const seg = (t * 26) % 1; // 26 internodes
    if (t > 0.06 && seg > 0.93) continue; // node of Ranvier: a gap
    const c = curve.getPoint(t), tan = curve.getTangent(t);
    const nrm = new THREE.Vector3(-tan.y, tan.x, 0).normalize(), bin = new THREE.Vector3().crossVectors(tan, nrm);
    const sheath = t > 0.06 ? 0.072 * Math.sin(Math.PI * Math.min(1, seg / 0.93)) ** 0.4 : 0.048;
    const a = r() * Math.PI * 2, rr = sheath * (0.88 + r() * 0.24);
    push(c.x + nrm.x * Math.cos(a) * rr + bin.x * Math.sin(a) * rr, c.y + nrm.y * Math.cos(a) * rr + bin.y * Math.sin(a) * rr,
      c.z + bin.z * Math.sin(a) * rr, 0.3 + 0.55 * t, 0.95, 0.85);
  }

  // Terminal arbor: clean branches ending in bouton clusters.
  const end = curve.getPoint(1), endDir = curve.getTangent(1);
  kind = 3;
  for (let b = 0; b < 7; b++) {
    const dir = endDir.clone().add(new THREE.Vector3(gauss() * 0.85, gauss() * 0.85, gauss() * 0.6)).normalize();
    const p = end.clone(), steps = 20 + Math.round(r() * 14);
    for (let i = 0; i < steps; i++) {
      dir.add(new THREE.Vector3(gauss() * 0.1, gauss() * 0.1, gauss() * 0.08)).normalize();
      p.addScaledVector(dir, 0.032);
      kind = 3;
      for (let j = 0; j < 2; j++) push(p.x + gauss() * 0.01, p.y + gauss() * 0.01, p.z + gauss() * 0.01, 0.86 + 0.1 * (i / steps), 0.8, 0.8);
    }
    kind = 4;
    for (let j = 0; j < 45; j++) push(p.x + gauss() * 0.055, p.y + gauss() * 0.045, p.z + gauss() * 0.055, 1, 1.15, 1);
  }

  return { pos: new Float32Array(P), life: new Float32Array(L), along: new Float32Array(A), size: new Float32Array(S), tone: new Float32Array(T), kind: new Float32Array(K), count: P.length / 3 };
}

// One firing, in model seconds from its start. Schematic timing, not a recording: the order is the biology
// (input travels in along the dendrites, the cell body reaches threshold, the impulse leaves at the axon
// hillock and jumps node to node along the myelinated axon, then the terminals release onto the muscle).
export const FIRE = { input: 0.9, soma: 0.85, hillock: 1.05, node: 0.05, nodes: 26 } as const;
const ARRIVE = FIRE.hillock + (FIRE.nodes + 1) * FIRE.node; // the impulse reaches the terminal arbor
export type Phase = "input" | "soma" | "axon" | "muscle" | "rest";
export const phaseAt = (t: number): Phase =>
  t < FIRE.soma ? "input" : t < FIRE.hillock ? "soma" : t < ARRIVE ? "axon" : t < ARRIVE + 0.9 ? "muscle" : "rest";

const vert = /* glsl */ `
  attribute float aLife; attribute float aAlong; attribute float aSize; attribute float aTone; attribute float aKind;
  uniform float uProgress; uniform float uCycle; uniform float uPulse; uniform float uPx;
  varying float vAlpha; varying float vTone; varying float vSig;
  // Event envelope: smooth attack, exponential decay, zero before the event (nothing pops).
  float burst(float age, float rise, float fall) {
    if (age <= 0.0) return 0.0;
    return smoothstep(0.0, rise, age) * exp(-max(0.0, age - rise) / fall);
  }
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float alive = smoothstep(uProgress - 0.06, uProgress + 0.06, aLife);
    float a = mix(0.075, 1.0, alive);
    float t = uCycle, sig = 0.0;
    if (aKind > 0.5 && aKind < 1.5) {
      // Dendrites: synaptic input travels inward, from the distal branches toward the cell body.
      float k = clamp(t / ${FIRE.input.toFixed(2)}, 0.0, 1.0);
      float front = mix(0.5, 0.02, k);
      sig = 0.75 * exp(-pow((aAlong - front) * 13.0, 2.0)) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.82, 1.0, k));
    } else if (aKind < 0.5 && aKind > -0.5) {
      // Cell body: inputs summed to threshold.
      sig = 0.7 * burst(t - ${FIRE.soma.toFixed(2)}, 0.12, 0.3);
    } else if (aKind > 1.5 && aKind < 2.5) {
      // Axon: the impulse is regenerated only at the nodes of Ranvier and jumps the myelinated internodes.
      float u = (aAlong - 0.3) / 0.55 * ${FIRE.nodes.toFixed(1)};
      float w = u - 0.965, n = floor(w + 0.5), d = abs(w - n);
      float env = burst(t - (${FIRE.hillock.toFixed(2)} + (n + 1.0) * ${FIRE.node.toFixed(3)}), 0.04, 0.16);
      sig = env * (1.7 * exp(-d * d * 36.0) + 0.3 * exp(-d * d * 4.0));
    } else if (aKind > 2.5 && aKind < 3.5) {
      sig = 0.8 * burst(t - (${ARRIVE.toFixed(3)} + (aAlong - 0.86) * 2.0), 0.05, 0.25);
    } else if (aKind > 3.5) {
      // Terminal boutons: release onto the muscle.
      sig = burst(t - ${(ARRIVE + 0.22).toFixed(3)}, 0.06, 0.45);
    }
    sig *= uPulse * alive; // dead points carry nothing
    if (aKind < -0.5) a = 0.1;
    vAlpha = a * (0.55 + 0.45 * aTone) + sig * 1.1;
    vTone = aTone;
    vSig = clamp(sig, 0.0, 1.0);
    gl_PointSize = aSize * uPx * (34.0 / -mv.z) * (1.0 + min(sig, 1.5) * 0.9);
  }
`;
const frag = /* glsl */ `
  varying float vAlpha; varying float vTone; varying float vSig;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float disc = smoothstep(0.5, 0.18, d);
    // Clean drafting-sheet palette: light slate/ink base with #d92d20 crimson firing impulse.
    vec3 lead = vec3(0.66, 0.68, 0.71);
    vec3 ink = vec3(0.18, 0.19, 0.21);
    vec3 pulseRed = vec3(0.851, 0.176, 0.125);
    vec3 base = mix(lead, ink, clamp(vTone, 0.0, 1.0));
    vec3 col = mix(base, pulseRed, clamp(vSig * 1.25, 0.0, 1.0));
    gl_FragColor = vec4(col, disc * min(1.0, vAlpha * 0.58 + vSig * 0.42));
  }
`;

export interface CloudDrive {
  /** "splash": the whole cell, smaller and nearer the middle, so the impulse is seen reaching the terminals. */
  frame?: "hero" | "splash";
  /** 0..1, how far function has been lost (driven by time or scroll by the caller). */
  progress: { current: number };
  pointer: { current: [number, number] };
  pulse: number;
  /** Seconds between firings, in model time. */
  period: number;
  /** Model seconds per real second. */
  speed: number;
  /** Told when the firing phase changes (for the readout). */
  onPhase?: (p: Phase) => void;
}

function Points({ drive, still }: { drive: CloudDrive; still: boolean }) {
  const cloud = useMemo(buildNeuron, []);
  const group = useRef<THREE.Group>(null);
  const { size, gl, invalidate } = useThree();
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    uniforms: { uProgress: { value: drive.progress.current }, uCycle: { value: 0 }, uPulse: { value: drive.pulse }, uPx: { value: 1 } },
  }), [drive]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(cloud.pos, 3));
    g.setAttribute("aLife", new THREE.BufferAttribute(cloud.life, 1));
    g.setAttribute("aAlong", new THREE.BufferAttribute(cloud.along, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(cloud.size, 1));
    g.setAttribute("aTone", new THREE.BufferAttribute(cloud.tone, 1));
    g.setAttribute("aKind", new THREE.BufferAttribute(cloud.kind, 1));
    return g;
  }, [cloud]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  // Frame the neuron: right of the headline on wide screens, above it on narrow ones.
  const aspect = size.width / Math.max(1, size.height);
  // Narrow screens give the canvas its own box above the text (see landing.css), so centre it there.
  const wide = aspect > 1.25;
  const splash = drive.frame === "splash";
  const scale = wide
    ? splash ? Math.min(0.86, 0.4 + aspect * 0.24) : Math.min(1.08, 0.5 + aspect * 0.27)
    : splash ? Math.min(0.56, 0.3 + aspect * 0.3) : Math.min(0.7, 0.36 + aspect * 0.3);
  // Wide: right of the headline; between 1.25 and 1.6 the copy column is relatively wider, so move further right.
  const offset: [number, number, number] = wide && splash ? [1.15 + (aspect - 1.6) * 1.5, 0.45, 0]
    : wide ? [1.7 + (aspect - 1.6) * 1.6 + Math.max(0, 1.6 - aspect) * 2.2, -0.2, 0] : splash ? [-0.3, 1.25, 0] : [-0.45, 0.35, 0];
  useEffect(() => { invalidate(); }, [size, invalidate]);

  const cycle = useRef({ t: 0, phase: "" as Phase | "" });
  useFrame((_, delta) => {
    const u = mat.uniforms;
    u.uPx.value = gl.getPixelRatio() * (size.height / 900);
    u.uProgress.value = drive.progress.current;
    // Time-based and clamped, so a frame after a pause or a background tab doesn't jump.
    const c = cycle.current;
    if (!still) {
      c.t += Math.min(delta, 1 / 30) * drive.speed;
      if (c.t >= drive.period) c.t -= drive.period;
      const p = phaseAt(c.t);
      if (p !== c.phase) { c.phase = p; drive.onPhase?.(p); }
    }
    u.uCycle.value = still ? -1 : c.t;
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
