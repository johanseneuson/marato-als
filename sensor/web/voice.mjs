// Syllable-repetition (pa-ta-ka) features: a line-by-line port of core/vocals.py (syllable_onsets, ddk_features),
// so the browser gives the same numbers as the analysis on real VOC-ALS recordings (paper/results/T98.md).
// Pure functions, no DOM: used by voice.html and checked against Python by voice_check.mjs.

export function percentile(values, p) {
  const s = Float64Array.from(values).sort();
  if (!s.length) return NaN;
  const k = (s.length - 1) * (p / 100), lo = Math.floor(k), hi = Math.ceil(k);
  return s[lo] + (s[hi] - s[lo]) * (k - lo);
}

// scipy.signal.find_peaks(x, height, distance, prominence) for the subset we use, applied in scipy's order:
// local maxima (plateau → middle sample) → height → distance (higher peaks win) → prominence.
export function findPeaks(x, { height = -Infinity, distance = 1, prominence = 0 } = {}) {
  let peaks = [];
  for (let i = 1; i < x.length - 1; i++) {
    if (x[i - 1] < x[i]) {
      let j = i;
      while (j + 1 < x.length - 1 && x[j + 1] === x[i]) j++;
      if (x[j + 1] < x[i]) { peaks.push(Math.floor((i + j) / 2)); i = j; }
    }
  }
  peaks = peaks.filter((p) => x[p] >= height);
  if (distance > 1 && peaks.length) {
    const keep = new Array(peaks.length).fill(true);
    const order = peaks.map((_, k) => k).sort((a, b) => x[peaks[a]] - x[peaks[b]] || a - b).reverse();
    for (const k of order) {
      if (!keep[k]) continue;
      for (let j = k - 1; j >= 0 && peaks[k] - peaks[j] < distance; j--) keep[j] = false;
      for (let j = k + 1; j < peaks.length && peaks[j] - peaks[k] < distance; j++) keep[j] = false;
    }
    peaks = peaks.filter((_, k) => keep[k]);
  }
  const prom = (p) => {
    let leftMin = x[p], rightMin = x[p];
    for (let i = p - 1; i >= 0 && x[i] <= x[p]; i--) leftMin = Math.min(leftMin, x[i]);
    for (let i = p + 1; i < x.length && x[i] <= x[p]; i++) rightMin = Math.min(rightMin, x[i]);
    return x[p] - Math.max(leftMin, rightMin);
  };
  return peaks.filter((p) => prom(p) >= prominence);
}

// 10 ms RMS envelope in dB, smoothed over 3 frames (zero-padded like np.convolve mode="same").
export function envelopeDb(x, sr) {
  const hop = Math.floor(sr * 0.01), frames = Math.floor(x.length / hop);
  const env = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) s += x[i] * x[i];
    env[f] = Math.sqrt(s / hop);
  }
  const db = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    const sm = ((f > 0 ? env[f - 1] : 0) + env[f] + (f < frames - 1 ? env[f + 1] : 0)) / 3;
    db[f] = 20 * Math.log10(sm + 1e-6);
  }
  return db;
}

// Times (s) of syllable energy peaks: peaks at least 70 ms apart, above an adaptive level.
export function syllableOnsets(x, sr) {
  const peakAbs = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const xn = Float64Array.from(x, (v) => v / peakAbs);
  const db = envelopeDb(xn, sr);
  if (db.length < 10) return { times: [], db };
  const floor = percentile(db, 10), top = Math.max(...db);
  const peaks = findPeaks(db, { distance: 7, prominence: Math.max(3, 0.2 * (top - floor)), height: floor + 0.35 * (top - floor) });
  return { times: peaks.map((p) => p * 0.01), db };
}

export function ddkFeatures(x, sr) {
  const { times } = syllableOnsets(x, sr);
  if (times.length < 4) return { ddk_rate: NaN, ddk_irregularity: NaN, syllables: times.length, times };
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length); // numpy std (ddof 0)
  return { ddk_rate: (times.length - 1) / (times.at(-1) - times[0]), ddk_irregularity: sd / mean, syllables: times.length, times };
}

// Reference: syllable rate (/s) in real VOC-ALS recordings, median and IQR per group (paper/results/T104.md, from
// python -m core.vocals data). 8 kHz phone recordings in Italian; indicative only.
export const VOC_ALS_REFERENCE = [
  { group: "healthy", n: 51, q25: 2.19, median: 2.76, q75: 3.27 },
  { group: "ALS, swallowing normal (4)", n: 57, q25: 2.13, median: 2.66, q75: 3.14 },
  { group: "ALS, swallowing early change (3)", n: 27, q25: 1.63, median: 2.06, q75: 2.46 },
  { group: "ALS, swallowing impaired (≤ 2)", n: 16, q25: 1.39, median: 1.5, q75: 1.7 },
];

// Synthetic test signal (same as tests/test_vocals.py): n 80 ms 150 Hz bursts at `rate`/s, faint noise.
export function toneBursts(rate, n, sr = 8000, seed = 1) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gap = 1 / rate, times = Array.from({ length: n }, (_, k) => 0.3 + k * gap);
  const x = Float64Array.from({ length: Math.floor(sr * (times.at(-1) + 0.6)) }, () => (rand() - 0.5) * 0.007);
  const len = Math.floor(0.08 * sr);
  for (const t of times) {
    const i0 = Math.floor(t * sr);
    for (let i = 0; i < len; i++) x[i0 + i] += Math.sin((2 * Math.PI * 150 * i) / sr) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (len - 1)));
  }
  return x;
}
