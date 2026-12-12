import { useRef, useState } from "react";
import { fill } from "../../i18n";
import BeforeAfter from "../motion/BeforeAfter";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import Provenance from "../motion/Provenance";
import { DEMO, DEMO_PROV } from "../sources";
import { useS } from "../strings";

// Chance of having reached each threshold (1 - survival) on one calendar axis: months since visit 1.
const W = 640, H = 340, M = { l: 52, r: 140, t: 22, b: 48 };
const MAXD = 730;
const x = (d: number) => M.l + (Math.min(d, MAXD) / MAXD) * (W - M.l - M.r);
const y = (p: number) => M.t + (1 - p) * (H - M.t - M.b);
const MONTH = 30.44;

const v1 = DEMO.forecasts.visit1, v3 = DEMO.forecasts.visit3;

function path(curve: [number, number][], shift: number) {
  const pts = curve.map(([d, s]) => [d + shift, 1 - s] as const).filter(([d]) => d <= MAXD + 30);
  return pts.map(([d, p], i) => `${i ? "L" : "M"}${x(d).toFixed(1)} ${y(p).toFixed(1)}`).join(" ");
}
const at = (curve: [number, number][], shift: number) => {
  const last = curve.filter(([d]) => d + shift <= MAXD).at(-1)!;
  return { cx: x(last[0] + shift), cy: y(1 - last[1]) };
};

function Axes() {
  const s = useS();
  return (
    <g className="lp-axes">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={M.l} x2={W - M.r} y1={y(p)} y2={y(p)} className={p === 0 ? "lp-axis" : "lp-grid-line"} />
          <text x={M.l - 10} y={y(p) + 4} textAnchor="end">{Math.round(p * 100)}%</text>
        </g>
      ))}
      {[0, 6, 12, 18, 24].map((m) => (
        <text key={m} x={x(m * MONTH)} y={H - M.b + 20} textAnchor="middle">{m}</text>
      ))}
      <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" className="lp-axis-title">{s("axisX")}</text>
      {[0, 90, 180].map((d, i) => (
        <g key={d} className="lp-visit-tick">
          <line x1={x(d)} x2={x(d)} y1={M.t} y2={H - M.b} />
          <text x={x(d) + 4} y={M.t + 10}>V{i + 1}</text>
        </g>
      ))}
    </g>
  );
}

function Visit1({ ghost = false }: { ghost?: boolean }) {
  const s = useS();
  const n = at(v1.nutrition.curve, 0), b = at(v1.niv.curve, 0);
  return (
    <g className={ghost ? "lp-ghost" : "lp-curves"}>
      <path className="lp-c-nut" d={path(v1.nutrition.curve, 0)} pathLength={1} />
      <path className="lp-c-niv" d={path(v1.niv.curve, 0)} pathLength={1} />
      {!ghost && <>
        <text className="lp-end lp-t-nut" x={n.cx + 8} y={n.cy - 4}>{s("nutritionLine")}</text>
        <text className="lp-end lp-t-niv" x={b.cx + 8} y={b.cy + 14}>{s("nivLine")}</text>
      </>}
    </g>
  );
}

function Visit3() {
  const s = useS();
  const b = at(v3.niv.curve, 180);
  return (
    <g>
      <Visit1 ghost />
      <g className="lp-curves">
        <path className="lp-c-niv" d={path(v3.niv.curve, 180)} pathLength={1} />
        <line className="lp-c-nut" x1={x(180)} x2={x(180)} y1={y(0)} y2={y(1)} />
        <circle className="lp-dot-nut" cx={x(180)} cy={y(1)} r={5} />
        <text className="lp-end lp-t-nut" x={x(180) + 10} y={y(1) + 5}>{s("nutritionLine")}: {s("reachedAt")}</text>
        <text className="lp-end lp-t-niv" x={b.cx + 8} y={b.cy + 4}>{s("nivLine")}</text>
      </g>
    </g>
  );
}

function Chart({ which }: { which: 1 | 3 }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lp-chart" aria-hidden="true">
      <Axes />
      {which === 1 ? <Visit1 /> : <Visit3 />}
    </svg>
  );
}

export default function ForecastFigure() {
  const s = useS();
  const { variant } = useMotion();
  const [pos, setPos] = useState(50);
  const root = useRef<HTMLElement>(null);
  const mo = (d: number) => Math.round(d / MONTH);
  const i1 = v1.inputs, i3 = v3.inputs;
  const wt = Math.round(((i3.weight_kg / DEMO_BASE_KG) - 1) * 100);

  // Bold: the forecast lines draw once when the figure arrives.
  useGSAP(() => {
    if (variant !== "bold") return;
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.from(".lp-curves path", { strokeDashoffset: 1, strokeDasharray: "1 1", duration: 1.1, ease: "lpOut", stagger: 0.08,
        scrollTrigger: { trigger: ".lp-ba", start: "top 75%", once: true }, clearProps: "strokeDasharray,strokeDashoffset" });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-forecast" ref={root} aria-labelledby="forecast-h">
      <div className="lp-wrap">
        <h2 id="forecast-h" className="lp-h2">{s("sliderH")}</h2>
        <div className="lp-grid lp-forecast-grid">
          <figure className="lp-fig">
            <figcaption className="lp-fig-head">
              <span className="lp-fig-title">{s("sliderFig")}</span>
              <span className="lp-synth">{s("sliderSynthetic")}</span>
            </figcaption>
            <div className="lp-ba-labels" aria-hidden="true">
              <span>{s("visit1")}</span><span>{s("visit3")}</span>
            </div>
            <BeforeAfter before={<Chart which={1} />} after={<Chart which={3} />} label={s("sliderLabel")}
              hint={variant === "bold"} onChange={setPos}
              valueText={(p) => `${s("visit1")}: ${Math.round(p)}%. ${s("visit3")}: ${100 - Math.round(p)}%.`} />
            <p className="lp-hint-static">{s("sliderHint")}</p>
            <p className="lp-source">
              <Provenance prov={DEMO_PROV} label={s("sliderSynthetic")}>
                {fill(s("sliderSource"), { date: DEMO.baked, cmd: "bake_forecasts.py" })}
              </Provenance>
            </p>
          </figure>
          <div className="lp-forecast-text" aria-live="off">
            <div className="lp-sum" data-on={pos >= 50 || undefined}>
              <h3>{s("visit1")}</h3>
              <p>{fill(s("sumV1"), { total: i1.alsfrs_total, sw: i1.swallowing, fvc: i1.fvc_pct_pred,
                nut: mo(v1.nutrition.median_days), niv: mo(v1.niv.median_days), p: Math.round(v1.p_resp_first * 100) })}</p>
            </div>
            <div className="lp-sum" data-on={pos < 50 || undefined}>
              <h3>{s("visit3")}</h3>
              <p>{fill(s("sumV3"), { total: i3.alsfrs_total, sw: i3.swallowing, wt: wt > 0 ? `+${wt}` : `−${Math.abs(wt)}`,
                fvc: i3.fvc_pct_pred, niv: mo(v3.niv.median_days) })}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Baseline weight of S0001 (fixtures/patient_example.json, weight_baseline_kg).
const DEMO_BASE_KG = 74.0;
