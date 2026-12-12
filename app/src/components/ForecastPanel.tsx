import { useEffect, useState } from "react";
import { MONTH, NIV, NUTRITION } from "../format";
import { monthsIn, useLang, useT, type Key } from "../i18n";
import type { EventForecast, Forecast } from "../types";

const W = 780, H = 340, L = 38, R = 108, T = 18, PLOT = 274;

const met = (f: EventForecast) => f.p90_days === 0;
const SHORT: Record<string, Key> = { [NUTRITION.name]: "nutritionShort", [NIV.name]: "breathingShort" };
const FULL: Record<string, Key> = { [NUTRITION.name]: "nutrition", [NIV.name]: "niv" };

function at(curve: number[][], day: number) {
  if (day <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [d0, s0] = curve[i - 1], [d1, s1] = curve[i];
    if (day <= d1) return s0 + ((s1 - s0) * (day - d0)) / (d1 - d0);
  }
  return null;
}

export default function ForecastPanel({ forecast, previous }: { forecast: Forecast; previous?: Forecast | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const lang = useLang();
  const t = useT();
  const months = (d: number) => monthsIn(lang, d);
  const events = [
    { ...NUTRITION, color: "var(--nutrition)", f: forecast.nutrition, before: previous?.nutrition },
    { ...NIV, color: "var(--niv)", f: forecast.niv, before: previous?.niv },
  ];
  const open = events.filter((e) => !met(e.f));
  const xMax = Math.max(360, ...open.map((e) => e.f.curve[e.f.curve.length - 1][0]));
  const x = (d: number) => L + (Math.min(d, xMax) / xMax) * (W - L - R);
  const y = (risk: number) => T + (1 - risk) * PLOT;
  const step = xMax > 720 ? 6 : 3;
  const ticks = Array.from({ length: Math.floor(xMax / MONTH / step) + 1 }, (_, i) => i * step);
  const resp = Math.round(forecast.p_resp_first * 100);
  const act = forecast.act_before_day;

  // Compute non-overlapping Y positions for end-of-line labels (min 18px vertical separation)
  const endLabels = events
    .map((e) => {
      const isMet = met(e.f) || e.f.curve.length <= 1;
      const lastPt = e.f.curve[e.f.curve.length - 1];
      const risk = isMet ? 1 : 1 - lastPt[1];
      const pct = Math.round(risk * 100);
      return {
        name: e.name,
        color: e.color,
        text: `${t(SHORT[e.name])} ${pct}%`,
        y: y(risk),
      };
    })
    .sort((a, b) => a.y - b.y);
  const MIN_GAP = 18;
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < MIN_GAP) {
      endLabels[i].y = Math.min(T + PLOT, endLabels[i - 1].y + MIN_GAP);
    }
  }

  const spoken = events
    .map((e) => `${t(FULL[e.name])}: ${met(e.f) ? t("alreadyMet") : months(e.f.median_days)}`)
    .concat(`${t("actBefore")}: ${act > 0 ? months(act) : t("now")}`)
    .join(". ");
  const [say, setSay] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSay(spoken), 900);
    return () => window.clearTimeout(id);
  }, [spoken]);

  return (
    <section className="fc-stage" aria-label={t("forecastFrom")}>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      <div className="fc-facts">
        <div className="fc-act" title={`act_before_day · model ${forecast.model}`}>
          <span className="pv-k">{t("actBefore")}</span>
          <strong className="fc-act-num">{act > 0 ? months(act) : t("now")}</strong>
          <span className="muted small">{act > 0 ? t("actChance") : t("criterionMet")}</span>
        </div>

        <div className="fc-rows">
          {events.map((e) => (
            <div key={e.name} className="fc-row" title={`${t(FULL[e.name])} · median and 80% range`}>
              <span className="fc-row-label">
                <i style={{ background: e.color }} />
                {t(SHORT[e.name])}
              </span>
              {met(e.f) ? (
                <strong className="fc-row-val">{t("alreadyMet")}</strong>
              ) : (
                <strong className="fc-row-val">
                  {months(e.f.median_days)}
                  <span className="fc-row-range">
                    ({months(e.f.p10_days)}–{months(e.f.p90_days)})
                  </span>
                </strong>
              )}
            </div>
          ))}
        </div>

        <div className="fc-first" title={`p_resp_first = ${forecast.p_resp_first}`}>
          <div className="fc-first-head">
            <span>
              {t("nutritionShort")} <strong>{100 - resp}%</strong>
            </span>
            <span>
              {t("breathingShort")} <strong>{resp}%</strong>
            </span>
          </div>
          <div className="meter" role="img" aria-label={`${100 - resp}% nutrition first, ${resp}% breathing first`}>
            <i style={{ width: `${100 - resp}%`, background: "var(--nutrition)" }} />
            <i style={{ width: `${resp}%`, background: "var(--niv)" }} />
          </div>
        </div>
      </div>

      <figure className="fc-chart-wrap">
        <figcaption className="fc-chart-bar">
          <span className="readout" aria-live="polite">
            {hover !== null
              ? `${months(hover)}: ` +
                open
                  .map((e) => {
                    const s = at(e.f.curve, hover);
                    return `${e === open[0] ? "" : " · "}${t(SHORT[e.name])} ${s === null ? "n/a" : Math.round((1 - s) * 100) + "%"}`;
                  })
                  .join("")
              : ""}
          </span>
        </figcaption>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={
            "Chance that each criterion has been reached, over the months ahead. " +
            events
              .map((e) =>
                met(e.f)
                  ? `${t(FULL[e.name])}: ${t("alreadyMet")}`
                  : `${t(FULL[e.name])}: median ${months(e.f.median_days)}, 80% range ${months(e.f.p10_days)} to ${months(e.f.p90_days)}`,
              )
              .join("; ")
          }
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const delta = e.key === "ArrowRight" ? MONTH : -MONTH;
            setHover((h) => Math.min(xMax, Math.max(0, (h ?? 0) + delta)));
          }}
          onBlur={() => setHover(null)}
          onMouseMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * W;
            setHover(px < L || px > W - R ? null : ((px - L) / (W - L - R)) * xMax);
          }}
          onMouseLeave={() => setHover(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((r) => (
            <g key={r}>
              <line className="grid" x1={L} y1={y(r)} x2={W - R} y2={y(r)} />
              <text className="tick" x={L - 8} y={y(r) + 3.5} textAnchor="end">
                {Math.round(r * 100)}%
              </text>
            </g>
          ))}

          {ticks.map((m) => (
            <text key={m} className="tick" x={x(m * MONTH)} y={T + PLOT + 18} textAnchor="middle">
              {m === 0 ? "0" : `${m}m`}
            </text>
          ))}

          {act > 0 && act <= xMax && (
            <>
              <rect className="act-window" x={L} y={T} width={x(act) - L} height={PLOT} />
              <line className="threshold" x1={x(act)} y1={T} x2={x(act)} y2={T + PLOT} />
              <text className="act-label" x={x(act) + 5} y={T + 12}>
                {t("actBefore")} ({months(act)})
              </text>
            </>
          )}

          {open.map(
            (e) =>
              e.before &&
              !met(e.before) && (
                <polyline
                  key={`${e.name}-prev`}
                  fill="none"
                  stroke={e.color}
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  opacity="0.28"
                  points={e.before.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")}
                />
              ),
          )}

          {events.map((e, idx) => {
            const isMet = met(e.f) || e.f.curve.length <= 1;
            if (isMet) {
              const bothMet = events.every((ev) => met(ev.f) || ev.f.curve.length <= 1);
              const ym = y(1) + (bothMet && idx === 1 ? 3 : 0);
              return (
                <g key={e.name}>
                  <line x1={L} y1={ym} x2={W - R} y2={ym} stroke={e.color} strokeWidth="2" strokeDasharray="5 4" />
                  <circle cx={L} cy={ym} r="3.5" fill={e.color} />
                </g>
              );
            }
            const pts = e.f.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ");
            return (
              <g key={e.name}>
                <polyline fill="none" stroke={e.color} strokeWidth="2" points={pts} />
                {e.f.median_days <= xMax && <circle cx={x(e.f.median_days)} cy={y(0.5)} r="3.5" fill={e.color} />}
              </g>
            );
          })}

          {/* Collision-free direct end-of-line labels */}
          {endLabels.map((lbl) => (
            <text key={lbl.name} className="line-label" x={W - R + 8} y={lbl.y + 4} fill={lbl.color}>
              {lbl.text}
            </text>
          ))}

          {hover !== null && (
            <g>
              <line className="crosshair" x1={x(hover)} y1={T} x2={x(hover)} y2={T + PLOT} />
              {open.map((e) => {
                const s = at(e.f.curve, hover);
                return s === null ? null : (
                  <circle
                    key={e.name}
                    cx={x(hover)}
                    cy={y(1 - s)}
                    r="4"
                    fill={e.color}
                    stroke="#fff"
                    strokeWidth="1.5"
                  />
                );
              })}
            </g>
          )}
        </svg>
      </figure>
    </section>
  );
}
