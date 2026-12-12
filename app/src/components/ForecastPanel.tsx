import { useEffect, useRef, useState } from "react";
import { MONTH, NIV, NUTRITION } from "../format";
import { monthsIn, useLang, useT, type Key } from "../i18n";
import type { EventForecast, Forecast } from "../types";

const H = 300, L = 44, T = 16, PLOT = 240;

const met = (f: EventForecast) => f.p90_days === 0;
const NAME: Record<string, Key> = { [NUTRITION.name]: "nutrition", [NIV.name]: "niv" };
const SHORT: Record<string, Key> = { [NUTRITION.name]: "nutritionShort", [NIV.name]: "breathingShort" };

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
  // The chart is drawn at the figure's real width, so its 11px labels stay 11px on a phone.
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(1000);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const R = W < 600 ? 84 : 112;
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

  const spoken = events
    .map((e) => `${t(NAME[e.name])}: ${met(e.f) ? t("alreadyMet") : months(e.f.median_days)}`)
    .concat(`${t("actBefore")}: ${act > 0 ? months(act) : t("now")}`)
    .join(". ");
  const [say, setSay] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSay(spoken), 900);
    return () => window.clearTimeout(id);
  }, [spoken]);

  return (
    <section className="fc" aria-label={t("forecastFrom")}>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      <div className="kpis">
        <div className="kpi kpi-ink" title={`act_before_day · model ${forecast.model}`}>
          <span className="kpi-label">{t("actBefore")}</span>
          <strong className="kpi-value">{act > 0 ? months(act) : t("now")}</strong>
          <span className="kpi-sub">{act > 0 ? t("actChance") : t("criterionMet")}</span>
        </div>
        {events.map((e) => (
          <div key={e.name} className={`kpi ${e.name === NUTRITION.name ? "kpi-nut" : "kpi-niv"}`} title={`${e.name} · median and 80% range`}>
            <span className="kpi-label">{t(NAME[e.name])}</span>
            <strong className="kpi-value">{met(e.f) ? t("alreadyMet") : months(e.f.median_days)}</strong>
            <span className="kpi-sub">
              {met(e.f) ? "" : `${t("range80")}: ${months(e.f.p10_days)}–${months(e.f.p90_days)}`}
            </span>
          </div>
        ))}
        <div className="kpi kpi-ink" title={`p_resp_first = ${forecast.p_resp_first}`}>
          <span className="kpi-label">{t("whatFirst")}</span>
          <strong className="kpi-value">{Math.max(resp, 100 - resp)}%</strong>
          <span className="kpi-sub">{resp >= 50 ? t("respFirst") : t("nutFirst")}</span>
          <div className="meter fc-meter" role="img" aria-label={`${100 - resp}% ${t("nutFirst")}, ${resp}% ${t("respFirst")}`}>
            <i style={{ width: `${100 - resp}%`, background: "var(--nutrition)" }} />
            <i style={{ width: `${resp}%`, background: "var(--niv)" }} />
          </div>
        </div>
      </div>

      <figure className="chart fc-chart" ref={box}>
        <figcaption>
          <span>{t("chanceTitle")}</span>
          <span className="readout" aria-live="polite">
            {hover !== null
              ? `${months(hover)}: ` +
                open
                  .map((e) => {
                    const s = at(e.f.curve, hover);
                    return `${e === open[0] ? "" : "   "}${t(SHORT[e.name])} ${s === null ? "–" : Math.round((1 - s) * 100) + "%"}`;
                  })
                  .join("")
              : ""}
          </span>
        </figcaption>

        {open.length > 0 && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={
              "Chance that each criterion has been reached, over the months ahead. " +
              open
                .map(
                  (e) =>
                    `${t(NAME[e.name])}: median ${months(e.f.median_days)}, 80% range ${months(e.f.p10_days)} to ${months(e.f.p90_days)}`,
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
            {[0, 0.5, 1].map((r) => (
              <g key={r}>
                <line className={r === 0 ? "axis" : "grid"} x1={L} y1={y(r)} x2={W - R} y2={y(r)} />
                <text className="tick" x={L - 8} y={y(r) + 3.5} textAnchor="end">
                  {Math.round(r * 100)}%
                </text>
              </g>
            ))}

            {ticks.map((m) => (
              <text key={m} className="tick" x={x(m * MONTH)} y={T + PLOT + 18} textAnchor="middle">
                {m === 0 ? t("tickNow") : `${m} m`}
              </text>
            ))}

            {act > 0 && act <= xMax && (
              <>
                <rect className="act-window" x={L} y={T} width={x(act) - L} height={PLOT} />
                <line className="threshold" x1={x(act)} y1={T} x2={x(act)} y2={T + PLOT} />
                <text className="act-label" x={x(act) + 6} y={T + 12}>
                  {t("actBeforeShort")} {months(act)}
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
                    opacity="0.3"
                    points={e.before.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ")}
                  />
                ),
            )}

            {open.map((e) => {
              const pts = e.f.curve.map(([d, s]) => `${x(d)},${y(1 - s)}`).join(" ");
              const lastPt = e.f.curve[e.f.curve.length - 1];
              const endY = y(1 - lastPt[1]);
              return (
                <g key={e.name}>
                  <polyline fill="none" stroke={e.color} strokeWidth="2" points={pts} />
                  {e.f.median_days <= xMax && <circle cx={x(e.f.median_days)} cy={y(0.5)} r="3.5" fill={e.color} />}
                  <text className="line-label" x={W - R + 10} y={endY + 4} fill={e.color}>
                    {t(SHORT[e.name])} {Math.round((1 - lastPt[1]) * 100)}%
                  </text>
                </g>
              );
            })}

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
        )}
      </figure>
    </section>
  );
}
