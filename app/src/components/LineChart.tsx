import { useState } from "react";
import { fill, useT } from "../i18n";

export interface Series {
  name: string;
  color: string;
  points: { x: number; y: number | null }[];
}

interface Props {
  title: string;
  unit?: string;
  series: Series[];
  yDomain: [number, number];
  xMax: number;
  threshold?: { y: number; label: string };
  format?: (y: number) => string;
}

const W = 540, H = 180, L = 32, R = 8, T = 10, B = 22;

export default function LineChart({ title, unit = "", series, yDomain, xMax, threshold, format }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const t = useT();
  const monthOf = (d: number) => fill(t("tickMonth"), { n: Math.round(d / 30.44) });
  const days = series[0].points.map((p) => p.x);
  const x = (d: number) => L + (d / Math.max(xMax, 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (H - T - B);
  const fmt = format ?? ((v: number) => `${v}${unit}`);
  const ticks = [yDomain[0], (yDomain[0] + yDomain[1]) / 2, yDomain[1]];
  // Screen readers get the first and last measured value of each series; arrow keys step through the visits.
  const summary = series.map((s) => {
    const pts = s.points.filter((p) => p.y !== null);
    if (!pts.length) return `${s.name}: not measured`;
    const a = pts[0], b = pts[pts.length - 1];
    return `${s.name}: ${fmt(a.y as number)} at first visit, ${fmt(b.y as number)} at month ${Math.round(b.x / 30.44)}`;
  }).join("; ");
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const last = days.length - 1;
    setHover((h) => e.key === "Home" ? 0 : e.key === "End" ? last
      : Math.min(last, Math.max(0, (h ?? last) + (e.key === "ArrowRight" ? 1 : -1))));
  };

  const nearest = (clientX: number, box: DOMRect) => {
    const at = ((clientX - box.left) / box.width) * W;
    let best = 0;
    days.forEach((d, i) => Math.abs(x(d) - at) < Math.abs(x(days[best]) - at) && (best = i));
    return best;
  };

  return (
    <figure className="chart">
      <figcaption>
        <span>{title}</span>
        <span className="readout" aria-live="polite">
          {hover !== null &&
            `${monthOf(days[hover])}: ` +
              series
                .map((s) => {
                  const v = s.points[hover]?.y;
                  return `${series.length > 1 ? s.name + " " : ""}${v === null || v === undefined ? "–" : fmt(v)}`;
                })
                .join("   ")}
        </span>
      </figcaption>
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>
          ))}
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}. ${summary}. Use left and right arrow keys to read each visit.`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setHover((h) => h ?? days.length - 1)}
        onBlur={() => setHover(null)}
        onMouseMove={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((tk) => (
          <g key={tk}>
            <line className={tk === yDomain[0] ? "axis" : "grid"} x1={L} x2={W - R} y1={y(tk)} y2={y(tk)} />
            <text className="tick" x={L - 6} y={y(tk) + 3.5} textAnchor="end">{Math.round(tk)}</text>
          </g>
        ))}
        <text className="tick" x={L} y={H - 5}>{t("tickFirst")}</text>
        <text className="tick" x={W - R} y={H - 5} textAnchor="end">{monthOf(xMax)}</text>
        {threshold && (
          <g>
            <line className="threshold" x1={L} x2={W - R} y1={y(threshold.y)} y2={y(threshold.y)} />
            <text className="tick" x={W - R} y={y(threshold.y) - 4} textAnchor="end">{threshold.label}</text>
          </g>
        )}
        {hover !== null && <line className="crosshair" x1={x(days[hover])} x2={x(days[hover])} y1={T} y2={H - B} />}
        {series.map((s) => {
          const pts = s.points.filter((p): p is { x: number; y: number } => p.y !== null);
          const clamp = (v: number) => Math.min(Math.max(v, yDomain[0]), yDomain[1]);
          return (
            <g key={s.name}>
              <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round"
                points={pts.map((p) => `${x(p.x)},${y(clamp(p.y))}`).join(" ")} />
              {pts.map((p) => (
                <circle key={p.x} cx={x(p.x)} cy={y(clamp(p.y))} r={3.5} fill={s.color} stroke="var(--surface)" strokeWidth={1.5} />
              ))}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
