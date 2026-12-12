import { useState } from "react";
import { MONTH, NIV, NUTRITION } from "../format";
import { monthsIn, useLang, useT, type Key } from "../i18n";
import type { EventForecast, Forecast } from "../types";
import "./PatientView.css";

// The one main thing on the patient screen: when to act, which need comes first, and the two risk curves.
// Every number carries a title with its source (API field, model, real vs synthetic data).
const W = 720, H = 300, L = 40, R = 92, T = 16, PLOT = 210;

const met = (f: EventForecast) => f.p90_days === 0;
const NAME: Record<string, Key> = { [NUTRITION.name]: "nutrition", [NIV.name]: "niv" };
const FIELD: Record<string, string> = { [NUTRITION.name]: "nutrition", [NIV.name]: "niv" };

/** Probability of still being event-free at a day, by linear interpolation of the curve. */
function at(curve: number[][], day: number) {
  if (day <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [d0, s0] = curve[i - 1], [d1, s1] = curve[i];
    if (day <= d1) return s0 + ((s1 - s0) * (day - d0)) / (d1 - d0);
  }
  return null;
}

export function sourceOf(forecast: Forecast, field: string) {
  return `Source: API forecast.${field} · model ${forecast.model} · ${forecast.synthetic_data ? "synthetic data" : "real data"}`;
}

export default function ForecastPanel({ forecast, previous }: { forecast: Forecast; previous?: Forecast | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const lang = useLang();
  const t = useT();
  const months = (d: number) => monthsIn(lang, d);
  const short = (name: string) => t(name === NUTRITION.name ? "nutritionShort" : "breathingShort");
  const src = (field: string) => sourceOf(forecast, field);
  const events = [
    { ...NUTRITION, f: forecast.nutrition, before: previous?.nutrition },
    { ...NIV, f: forecast.niv, before: previous?.niv },
  ];
  const open = events.filter((e) => !met(e.f));
  const xMax = Math.max(360, ...open.map((e) => e.f.curve[e.f.curve.length - 1][0]));
  const x = (d: number) => L + (Math.min(d, xMax) / xMax) * (W - L - R);
  const y = (risk: number) => T + (1 - risk) * PLOT;
  const step = xMax > 720 ? 6 : 3;
  const ticks = Array.from({ length: Math.floor(xMax / MONTH / step) + 1 }, (_, i) => i * step);
  const resp = Math.round(forecast.p_resp_first * 100);
  const act = forecast.act_before_day;
  const anyMet = open.length < events.length;

  // Direct labels at line ends, nudged apart when the curves end close together.
  const ends = open.map((e) => {
    const [d, s] = e.f.curve[e.f.curve.length - 1];
    return { e, x: x(d), y: y(1 - s) };
  });
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 16) {
    const [hi, lo] = ends[0].y < ends[1].y ? [ends[0], ends[1]] : [ends[1], ends[0]];
    hi.y -= 8; lo.y += 8;
  }

  return (
    <section className="forecast-hero" aria-labelledby="forecast-title">
      <h2 id="forecast-title" className="forecast-title">{t("forecastFrom")}</h2>
      <div className="forecast-grid">
        <div className="forecast-facts">
          <div className="fact fact-act">
            <span className="fact-label">{t("actBefore")}</span>
            <strong title={src("act_before_day")}>{act > 0 ? months(act) : t("now")}</strong>
            <span className="fact-note">{act > 0 ? t("actChance") : t("criterionMet")}</span>
          </div>
          {events.map((e) => (
            <div className="fact" key={e.name}>
              <span className="fact-label"><i style={{ background: e.color }} />{t(NAME[e.name])}</span>
              {met(e.f) ? (
                <strong title={src(`${FIELD[e.name]}.median_days`)}>{t("alreadyMet")}</strong>
              ) : (
                <>
                  <strong className="fact-mid" title={src(`${FIELD[e.name]}.median_days`)}>{months(e.f.median_days)}</strong>
                  <span className="fact-note" title={src(`${FIELD[e.name]}.p10_days / p90_days`)}>
                    {t("median")} · {t("range80")} {months(e.f.p10_days)} {t("to")} {months(e.f.p90_days)}
                  </span>
                </>
              )}
            </div>
          ))}
          {!anyMet && (
            <div className="fact first-fact" title={src("p_resp_first")}>
              <div className="first-labels">
                <span>{t("respFirst")} <strong>{resp}%</strong></span>
                <span>{t("nutFirst")} <strong>{100 - resp}%</strong></span>
              </div>
              <div className="meter" aria-hidden="true">
                <i style={{ width: `${resp}%`, background: NIV.color }} />
                <i style={{ width: `${100 - resp}%`, background: NUTRITION.color }} />
              </div>
            </div>
          )}
        </div>

        {open.length > 0 && (
          <figure className="forecast-chart">
            <figcaption>
              <span className="muted small">chance the criterion has been reached</span>
              <span className="readout">
                {hover !== null &&
                  `in ${months(hover)}: ` +
                    open
                      .map((e) => {
                        const s = at(e.f.curve, hover);
                        return `${e === open[0] ? "" : " · "}${short(e.name)} ${s === null ? "n/a" : Math.round((1 - s) * 100) + "%"}`;
                      })
                      .join("")}
              </span>
            </figcaption>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Chance that each criterion has been reached, over the months ahead"
              onMouseMove={(ev) => {
                const box = ev.currentTarget.getBoundingClientRect();
                const px = ((ev.clientX - box.left) / box.width) * W;
                setHover(px < L || px > W - R ? null : ((px - L) / (W - L - R)) * xMax);
              }}
              onMouseLeave={() => setHover(null)}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((r) => (
                <g key={r}>
                  <line className="grid" x1={L} x2={W - R} y1={y(r)} y2={y(r)} />
                  <text className="tick" x={L - 6} y={y(r) + 3} textAnchor="end">{r * 100}%</text>
                </g>
              ))}
              {ticks.map((m) => (
                <text key={m} className="tick" x={x(m * MONTH)} y={T + PLOT + 16} textAnchor="middle">
                  {m === 0 ? t("now").toLowerCase() : `${m} ${t("mo")}`}
                </text>
              ))}
              {/* 80% range of each outcome as a soft band under the curves */}
              {open.map((e, i) => (
                <rect key={`band-${e.name}`} x={x(e.f.p10_days)} width={Math.max(2, x(e.f.p90_days) - x(e.f.p10_days))}
                  y={T + PLOT - 8 - i * 9} height={6} rx={1} fill={e.color} opacity={0.22}>
                  <title>{`${t(NAME[e.name])}: 80% ${months(e.f.p10_days)}–${months(e.f.p90_days)}`}</title>
                </rect>
              ))}
              {act > 0 && (
                <g>
                  <line className="threshold" x1={x(act)} x2={x(act)} y1={T} y2={T + PLOT} />
                  <text className="tick act-label" x={x(act) + 5} y={T + 11}>{t("actBefore").toLowerCase()} · {months(act)}</text>
                </g>
              )}
              {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={T} y2={T + PLOT} />}
              {open.map(
                (e) =>
                  e.before && !met(e.before) && (
                    <polyline key={`before-${e.name}`} fill="none" stroke={e.color} strokeWidth={1.5} strokeDasharray="3 4"
                      opacity={0.4} points={e.before.curve.filter(([d]) => d <= xMax).map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")} />
                  ),
              )}
              {open.map((e) => (
                <polyline key={e.name} fill="none" stroke={e.color} strokeWidth={2} strokeLinejoin="round"
                  points={e.f.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")} />
              ))}
              {open.map((e) => (
                <circle key={`median-${e.name}`} cx={x(e.f.median_days)} cy={y(0.5)} r={3.5} fill={e.color}
                  stroke="var(--surface)" strokeWidth={1.5}>
                  <title>{`${t(NAME[e.name])}: ${t("median")} ${months(e.f.median_days)}`}</title>
                </circle>
              ))}
              {ends.map(({ e, x: ex, y: ey }) => (
                <text key={`label-${e.name}`} className="line-label" x={ex + 6} y={ey + 4} fill={e.color}>{short(e.name)}</text>
              ))}
            </svg>
          </figure>
        )}
      </div>
    </section>
  );
}
