import type { Day, FeatureKey } from "./types";

interface Props {
  days: Day[]; // already cut at the day being shown
  nDays: number;
  feature: FeatureKey;
  band?: { low: number; high: number; center: number; baselineEnd: number };
  alertDay: number | null;
  label: string;
}

const W = 360, H = 64, P = 4;

export default function Sparkline({ days, nDays, feature, band, alertDay, label }: Props) {
  const values = days.map((d) => d[feature]).filter((v): v is number => v !== null);
  const all = band ? [...values, band.low, band.high] : values;
  if (!all.length) return <svg viewBox={`0 0 ${W} ${H}`} className="spark" aria-label={`${label}: no data yet`} />;
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.12;
  const x = (d: number) => P + (d / Math.max(nDays - 1, 1)) * (W - 2 * P);
  const y = (v: number) => P + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (H - 2 * P);

  // Break the line on missing days (AirPods not worn).
  const paths: string[] = [];
  let current = "";
  for (const d of days) {
    const v = d[feature];
    if (v === null) { if (current) paths.push(current); current = ""; continue; }
    current += `${current ? "L" : "M"}${x(d.day).toFixed(1)},${y(v).toFixed(1)}`;
  }
  if (current) paths.push(current);
  const last = [...days].reverse().find((d) => d[feature] !== null);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="spark" role="img"
      aria-label={`${label}, last ${days.length} days${band ? ", with the personal baseline band" : ""}`}>
      {band && (
        <>
          <rect className="spark-baseline" x={x(0)} y={P} width={x(band.baselineEnd) - x(0)} height={H - 2 * P} />
          <rect className="spark-band" x={x(0)} width={W - 2 * P} y={y(band.high)} height={Math.max(1, y(band.low) - y(band.high))} />
          <line className="spark-center" x1={x(0)} x2={W - P} y1={y(band.center)} y2={y(band.center)} />
        </>
      )}
      {alertDay !== null && alertDay <= (days.at(-1)?.day ?? -1) && (
        <line className="spark-alert" x1={x(alertDay)} x2={x(alertDay)} y1={P} y2={H - P} />
      )}
      {paths.map((p, i) => <path key={i} className="spark-line" d={p} />)}
      {last && <circle className="spark-now" cx={x(last.day)} cy={y(last[feature] as number)} r={3.2} />}
    </svg>
  );
}
