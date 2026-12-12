// NeckSense feature maths. Same definitions as sensor/ios/NeckSense/NeckFeatures.swift (keep them in sync).
// A sample is { t: seconds, pitch, yaw, roll } in degrees, relative to the calibrated upright pose.

export function unwrap(a) {
  if (!a.length) return [];
  let off = 0, prev = a[0];
  const out = [prev];
  for (const x of a.slice(1)) {
    let d = x + off - prev;
    while (d > 180) { off -= 360; d -= 360; }
    while (d < -180) { off += 360; d += 360; }
    prev = x + off;
    out.push(prev);
  }
  return out;
}

export function derivative(x, t) {
  const n = x.length;
  if (n < 3) return new Array(n).fill(0);
  return x.map((_, i) => {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1), dt = t[b] - t[a];
    return dt > 0 ? (x[b] - x[a]) / dt : 0;
  });
}

// 3-point moving average (camera pose at ~30 Hz is noisy; jerk explodes without it).
export function smooth(x) {
  if (x.length < 3) return x.slice();
  return x.map((_, i) => {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, x.length - 1);
    let s = 0;
    for (let k = a; k <= b; k++) s += x[k];
    return s / (b - a + 1);
  });
}

export function percentile(x, p) {
  if (!x.length) return 0;
  const s = [...x].sort((a, b) => a - b), r = (p / 100) * (s.length - 1);
  const lo = Math.floor(r), hi = Math.ceil(r);
  return s[lo] + (s[hi] - s[lo]) * (r - lo);
}

export const rms = (x) => (x.length ? Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) : 0);

export function integral(y, t) {
  let s = 0;
  for (let i = 1; i < y.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (t[i] - t[i - 1]);
  return s;
}

/** Movement features over one task segment. plane: "pitch" (nod) or "yaw" (turn). null if < 2 s or < 20 samples. */
export function movementFeatures(samples, plane = "pitch") {
  if (samples.length < 20) return null;
  const t = samples.map((s) => s.t);
  const T = t[t.length - 1] - t[0];
  if (T < 2) return null;
  const ang = (k) => smooth(unwrap(samples.map((s) => s[k])));
  const P = ang("pitch"), Y = ang("yaw"), R = ang("roll");
  const main = plane === "pitch" ? P : Y;
  const [o1, o2] = plane === "pitch" ? [Y, R] : [P, R];

  const v = derivative(main, t);
  const d1 = derivative(o1, t), d2 = derivative(o2, t);
  const vOff = d1.map((a, i) => Math.hypot(a, d2[i]));
  const absV = v.map(Math.abs);
  const vmax = Math.max(...absV);

  // Log dimensionless jerk: LDLJ = -ln( T^3 / v_peak^2 * ∫ (d²v/dt²)² dt )
  const jerk = derivative(derivative(v, t), t);
  let ldlj = 0;
  if (vmax > 0) {
    const dlj = (T ** 3 / (vmax * vmax)) * integral(jerk.map((j) => j * j), t);
    ldlj = dlj > 0 ? -Math.log(dlj) : 0;
  }
  const mainRms = rms(v);
  return {
    peak_vel_dps: percentile(absV, 95),
    smoothness: ldlj,
    offplane_ratio: mainRms > 0 ? rms(vOff) / mainRms : 0,
    range_deg: Math.max(...main) - Math.min(...main),
    duration_s: T,
  };
}

/** Longest continuous time (s) the head stays within tolDeg of upright (pitch and roll) during a hold segment. */
export function holdSeconds(samples, tolDeg = 10) {
  let best = 0, start = null;
  for (const s of samples) {
    const ok = Math.abs(s.pitch) <= tolDeg && Math.abs(s.roll) <= tolDeg;
    if (ok && start === null) start = s.t;
    if (!ok && start !== null) { best = Math.max(best, s.t - start); start = null; }
  }
  if (start !== null && samples.length) best = Math.max(best, samples[samples.length - 1].t - start);
  return best;
}

/** CONTRACT `sensor` dict from the routine segments { nod: [...], turn: [...], hold: [...] }. */
export function contractFeatures(seg) {
  const nod = movementFeatures(seg.nod || [], "pitch");
  if (!nod) return null;
  return {
    neck_peak_vel_dps: round(nod.peak_vel_dps, 1),
    neck_smoothness: round(nod.smoothness, 2),
    neck_offplane_ratio: round(nod.offplane_ratio, 3),
    hold_s: round(holdSeconds(seg.hold || []), 1),
  };
}

const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

/** Euler angles (deg) from MediaPipe's 4x4 facial transformation matrix (column-major Float32Array). */
export function eulerFromMatrix(m) {
  const r = (i, j) => m[j * 4 + i];
  const deg = 180 / Math.PI;
  return {
    pitch: Math.atan2(r(2, 1), r(2, 2)) * deg,
    yaw: Math.asin(Math.max(-1, Math.min(1, -r(2, 0)))) * deg,
    roll: Math.atan2(r(1, 0), r(0, 0)) * deg,
  };
}
