import { useEffect, useState } from "react";
import { MONTH, NIV, NUTRITION } from "../format";
import { monthsIn, useLang, useT, type Key } from "../i18n";
import type { EventForecast, Forecast } from "../types";

const W = 640, H = 300, L = 44, R = 16, T = 24, PLOT = 190, BAND = 34;

const met = (f: EventForecast) => f.p90_days === 0;
const NAME: Record<string, Key> = { [NUTRITION.name]: "nutrition", [NIV.name]: "niv" };

/** Probability of still being event-free at a day, by linear interpolation of the curve. */
function at(curve: number[][], day: number) {
  if (day <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [d0, s0] = curve[i - 1], [d1, s1] = curve[i];
    if (day <= d1) return s0 + ((s1 - s0) * (day - d0)) / (d1 - d0);
  }
  return null;
}

function Stat({ series, f }: { series: typeof NUTRITION; f: EventForecast }) {
  const lang = useLang();
  const t = useT();
  const months = (d: number) => monthsIn(lang, d);
  return (
    <div className="stat">
      <span className="stat-label"><i style={{ background: series.color }} />{t(NAME[series.name])}</span>
      {met(f) ? (
        <strong>{t("alreadyMet")}</strong>
      ) : (
        <>
          <strong>{months(f.median_days)}</strong>
          <span className="muted">{t("median")} · {t("range80")} {months(f.p10_days)} {t("to")} {months(f.p90_days)}</span>
        </>
      )}
    </div>
  );
}

export default function ForecastPanel({ forecast, previous }: { forecast: Forecast; previous?: Forecast | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const lang = useLang();
  const t = useT();
  const months = (d: number) => monthsIn(lang, d);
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
  // The numbers animate between visits, so screen readers get one sentence once they settle, not every frame.
  const spoken = events.map((e) => `${t(NAME[e.name])}: ${met(e.f) ? t("alreadyMet") : months(e.f.median_days)}`)
    .concat(`${t("actBefore")}: ${act > 0 ? months(act) : t("now")}`).join(". ");
  const [say, setSay] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSay(spoken), 900);
    return () => window.clearTimeout(id);
  }, [spoken]);

  return (
    <section className="card">
      <h2>{t("forecastFrom")}</h2>
      <p className="sr-only" aria-live="polite">{say}</p>
      <div className="stats">
        <Stat series={NUTRITION} f={forecast.nutrition} />
        <Stat series={NIV} f={forecast.niv} />
        <div className="stat act">
          <span className="stat-label">{t("actBefore")}</span>
          <strong>{act > 0 ? months(act) : t("now")}</strong>
          <span className="muted">
            {act > 0 ? t("actChance") : t("criterionMet")}
          </span>
        </div>
      </div>

      {open.length > 0 && (
        <>
          <div className="legend">
            {open.map((e) => (
              <span key={e.name}><i style={{ background: e.color }} />{t(NAME[e.name])}</span>
            ))}
            <span className="readout" aria-live="polite">
              {hover !== null &&
                `in ${months(hover)}: ` +
                  open
                    .map((e) => {
                      const s = at(e.f.curve, hover);
                      return `${e === open[0] ? "" : " · "}${t(NAME[e.name]).split(" ")[0]} ${s === null ? "n/a" : Math.round((1 - s) * 100) + "%"}`;
                    })
                    .join("")}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={"Chance that each criterion has been reached, over the months ahead. " +
              open.map((e) => `${t(NAME[e.name])}: median ${months(e.f.median_days)}, 80% range ${months(e.f.p10_days)} to ${months(e.f.p90_days)}`).join("; ") +
              ". Use left and right arrow keys to move one month."}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const step = e.key === "ArrowRight" ? MONTH : -MONTH;
              setHover((h) => Math.min(xMax, Math.max(0, (h ?? 0) + step)));
            }}
            onBlur={() => setHover(null)}
            onMouseMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const px = ((e.clientX - box.left) / box.width) * W;
              setHover(px < L || px > W - R ? null : ((px - L) / (W - L - R)) * xMax);
            }}
            onMouseLeave={() => setHover(null)}
          >
            <text className="tick" x={4} y={12}>chance the criterion has been reached</text>
            {act > 0 && (
              <g>
                <rect className="act-window" x={L} y={T} width={x(act) - L} height={PLOT} />
                <text className="tick act-label" x={L + 6} y={T + 13}>act-before window</text>
              </g>
            )}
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
            {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={T} y2={T + PLOT} />}
            {open.map(
              (e) =>
                e.before && !met(e.before) && (
                  <polyline key={`before-${e.name}`} fill="none" stroke={e.color} strokeWidth={1.5} strokeDasharray="4 4"
                    opacity={0.45} points={e.before.curve.filter(([d]) => d <= xMax).map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")} />
                ),
            )}
            {open.map((e) => (
              <polyline key={e.name} fill="none" stroke={e.color} strokeWidth={2} strokeLinejoin="round"
                points={e.f.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")} />
            ))}
            {open.map((e, i) => {
              const cy = T + PLOT + BAND + i * 18;
              return (
                <g key={e.name}>
                  <line x1={x(e.f.p10_days)} x2={x(e.f.p90_days)} y1={cy} y2={cy} stroke={e.color} strokeWidth={8}
                    strokeLinecap="round" opacity={0.3} />
                  <circle cx={x(e.f.median_days)} cy={cy} r={5} fill={e.color} stroke="var(--surface)" strokeWidth={2} />
                  <text className="tick" x={L - 6} y={cy + 3} textAnchor="end">80%</text>
                </g>
              );
            })}
          </svg>
        </>
      )}

      {!anyMet && (
        <div className="first">
          <div className="first-labels">
            <span>{t("respFirst")} <strong>{resp}%</strong></span>
            <span>{t("nutFirst")} <strong>{100 - resp}%</strong></span>
          </div>
          <div className="meter">
            <i style={{ width: `${resp}%`, background: NIV.color }} />
            <i style={{ width: `${100 - resp}%`, background: NUTRITION.color }} />
          </div>
        </div>
      )}
    </section>
  );
}
