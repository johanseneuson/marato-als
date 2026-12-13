import type { PatientTest } from "../api";
import { useLang } from "../i18n";
import type { Sensor } from "../types";
import { featureFit, MIN_SESSIONS, RECENT, trendSessions, type Acceleration, type Fit } from "./trend";
import "./TrendCard.css";

// Doctor view only: a straight line through this patient's own real phone tests (#315, core/trend.py).
type Lang = "en" | "es" | "ca";
const TEXT: Record<Lang, {
  title: string; method: string; demo: string; synth: string; few: (n: number) => string; perTest: string; ci: string;
  down: string; up: string; flat: string; test: string; noise: string; features: Record<string, string>;
  faster: string; lastVs: (n: number, recent: string, early: string) => string;
}> = {
  en: {
    title: "Trend across this patient's phone tests",
    method: "Straight-line fit (Theil-Sen) through this patient's own tests, x = test number; real and synthetic tests are never mixed. It describes this patient's own series; it is not a prediction.",
    demo: "Demo: recorded by healthy team members; any decline is acted on purpose.",
    synth: "SYNTHETIC: simulated tests made from this patient's ALSFRS-R, not real phone tests. Real tests replace them from the 4th one.",
    few: (n) => `${n} real test${n === 1 ? "" : "s"} so far: the trend needs at least ${MIN_SESSIONS}.`,
    perTest: "per test", ci: "95% CI", down: "Declining", up: "Improving", flat: "No clear change", test: "test",
    noise: "test-to-test noise",
    faster: "Accelerating", lastVs: (n, r, e) => `Last ${n} tests: ${r} per test, vs ${e} before.`,
    features: { neck_peak_vel_dps: "Up-down speed", turn_peak_vel_dps: "Left-right speed", hold_s: "Head held up",
      ddk_rate: "Syllable rate", neck_smoothness: "Smoothness" },
  },
  es: {
    title: "Tendencia en las pruebas del móvil de este paciente",
    method: "Recta ajustada (Theil-Sen) con las pruebas del propio paciente, x = número de prueba; nunca mezcla reales y sintéticas. Describe la serie del propio paciente; no es una predicción.",
    demo: "Demo: grabado por miembros sanos del equipo; cualquier descenso es simulado a propósito.",
    synth: "SINTÉTICO: pruebas simuladas a partir del ALSFRS-R de este paciente, no pruebas reales del móvil. Las reales las sustituyen a partir de la 4.ª.",
    few: (n) => `${n} prueba${n === 1 ? "" : "s"} real${n === 1 ? "" : "es"} por ahora: la tendencia necesita al menos ${MIN_SESSIONS}.`,
    perTest: "por prueba", ci: "IC 95%", down: "Empeora", up: "Mejora", flat: "Sin cambio claro", test: "prueba",
    noise: "ruido entre pruebas",
    faster: "Se acelera", lastVs: (n, r, e) => `Últimas ${n} pruebas: ${r} por prueba, frente a ${e} antes.`,
    features: { neck_peak_vel_dps: "Vel. arriba-abajo", turn_peak_vel_dps: "Vel. lateral", hold_s: "Cabeza sostenida",
      ddk_rate: "Sílabas por segundo", neck_smoothness: "Suavidad" },
  },
  ca: {
    title: "Tendència a les proves del mòbil d'aquest pacient",
    method: "Recta ajustada (Theil-Sen) amb les proves del mateix pacient, x = número de prova; mai barreja reals i sintètiques. Descriu la sèrie del mateix pacient; no és una predicció.",
    demo: "Demo: enregistrat per membres sans de l'equip; qualsevol descens és simulat expressament.",
    synth: "SINTÈTIC: proves simulades a partir de l'ALSFRS-R d'aquest pacient, no proves reals del mòbil. Les reals les substitueixen a partir de la 4a.",
    few: (n) => `${n} prova${n === 1 ? "" : "es"} real${n === 1 ? "" : "s"} de moment: la tendència en necessita almenys ${MIN_SESSIONS}.`,
    perTest: "per prova", ci: "IC 95%", down: "Empitjora", up: "Millora", flat: "Sense canvi clar", test: "prova",
    noise: "soroll entre proves",
    faster: "S'accelera", lastVs: (n, r, e) => `Darreres ${n} proves: ${r} per prova, davant de ${e} abans.`,
    features: { neck_peak_vel_dps: "Vel. amunt-avall", turn_peak_vel_dps: "Vel. lateral", hold_s: "Cap aguantat",
      ddk_rate: "Síl·labes per segon", neck_smoothness: "Suavitat" },
  },
};

// Higher is better for all of them (smoothness is negative: closer to 0 is smoother). Percent only for positive ones.
const FEATURES: { key: keyof Sensor; pct: boolean; unit: string; digits: number }[] = [
  { key: "neck_peak_vel_dps", pct: true, unit: "°/s", digits: 0 },
  { key: "turn_peak_vel_dps", pct: true, unit: "°/s", digits: 0 },
  { key: "hold_s", pct: true, unit: "s", digits: 1 },
  { key: "ddk_rate", pct: true, unit: "/s", digits: 1 },
  { key: "neck_smoothness", pct: false, unit: "", digits: 2 },
];

const W = 240, H = 70, P = 6;

function Chart({ points, f, acc, label }: { points: [number, number][]; f: Fit; acc: Acceleration | null; label: string }) {
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  // The 95% band: lines with the low and high slopes, pivoting on the fit at the middle test.
  const mid = (x0 + x1) / 2;
  const line = (s: number, a: number, b: number) => [f.intercept + f.slope * a + (s - f.slope) * (a - mid), f.intercept + f.slope * b + (s - f.slope) * (b - mid)];
  const [loA, loB] = line(f.lo, x0, x1), [hiA, hiB] = line(f.hi, x0, x1);
  const all = [...ys, loA, loB, hiA, hiB];
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 1) * 0.08;
  const X = (x: number) => P + ((x - x0) / Math.max(x1 - x0, 1)) * (W - 2 * P);
  const Y = (y: number) => P + (1 - (y - (lo - pad)) / (hi - lo + 2 * pad)) * (H - 2 * P);
  const fitA = f.intercept + f.slope * x0, fitB = f.intercept + f.slope * x1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend-chart" role="img" aria-label={label}>
      <polygon className="trend-band"
        points={`${X(x0)},${Y(loA)} ${X(x1)},${Y(loB)} ${X(x1)},${Y(hiB)} ${X(x0)},${Y(hiA)}`} />
      <line className="trend-fit" x1={X(x0)} y1={Y(fitA)} x2={X(x1)} y2={Y(fitB)} />
      {acc?.accelerating && (() => {
        const r = acc.recent, a = points[points.length - RECENT][0];
        return <line className="trend-recent" x1={X(a)} y1={Y(r.intercept + r.slope * a)} x2={X(x1)} y2={Y(r.intercept + r.slope * x1)} />;
      })()}
      {points.map(([x, y]) => <circle key={x} className="trend-dot" cx={X(x)} cy={Y(y)} r={3} />)}
    </svg>
  );
}

export default function TrendCard({ tests }: { tests: PatientTest[] }) {
  const s = TEXT[useLang() as Lang] ?? TEXT.en;
  const { sessions, synthetic } = trendSessions(tests);
  const rows = FEATURES.map((ft) => ({ ...ft, ...featureFit(sessions, ft.key) })).filter((r) => r.fit);
  const num = (x: number, d: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`;

  return (
    <section className="trend">
      <h3 className="sensor-group">{s.title}</h3>
      <p className="muted small">{s.method}</p>
      {!rows.length ? (
        <p className="muted">{s.few(sessions.length)}</p>
      ) : (
        <>
          <p className="trend-demo small">{synthetic ? s.synth : s.demo}</p>
          <div className="trend-grid">
            {rows.map((r) => {
              const f = r.fit as Fit;
              const usePct = r.pct && f.start > 0;
              const k = usePct ? 100 / f.start : 1;
              const d = usePct ? 1 : r.digits + 1;
              const unit = usePct ? "%" : ` ${r.unit}`.trimEnd();
              const verdict = !f.clear ? "flat" : f.slope > 0 ? "up" : "down";
              return (
                <div key={r.key} className="trend-row">
                  <div className="trend-head">
                    <strong>{s.features[r.key]}</strong>
                    <span className="trend-chips">
                      {r.acc?.accelerating && <span className="trend-chip trend-faster">{s.faster}</span>}
                      <span className={`trend-chip trend-${verdict}`}>{s[verdict]}</span>
                    </span>
                  </div>
                  <Chart points={r.points} f={f} acc={r.acc} label={`${s.features[r.key]}: ${f.n} ${s.test}`} />
                  <p className="trend-num">
                    <b>{num(f.slope * k, d)}{unit}</b> {s.perTest}
                    <span className="muted small"> · {s.ci} [{num(f.lo * k, d)}, {num(f.hi * k, d)}]
                      {" "}· n = {f.n}{usePct ? ` · ${s.noise} ${(100 * f.residSd / f.start).toFixed(1)}%` : ""}</span>
                  </p>
                  {r.acc?.accelerating && (
                    <p className="trend-acc small">
                      {s.lastVs(RECENT, `${num(r.acc.recent.slope * k, d)}${unit}`, `${num(r.acc.early.slope * k, d)}${unit}`)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
