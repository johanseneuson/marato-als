import { useRef, useState, useSyncExternalStore } from "react";
import { fill } from "../../i18n";
import BeforeAfter from "../motion/BeforeAfter";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import Provenance from "../motion/Provenance";
import { DEMO, DEMO_PROV } from "../sources";
import { useS } from "../strings";

// Chance of having reached each threshold (1 - survival) on one calendar axis: months since visit 1.
// Two geometries: on phones the viewBox is about the rendered width, so labels stay readable.
const MAXD = 730;
const MONTH = 30.44;
interface Geo { W: number; H: number; M: { l: number; r: number; t: number; b: number }; x: (d: number) => number; y: (p: number) => number }
function geo(narrow: boolean): Geo {
  const W = narrow ? 350 : 640, H = narrow ? 290 : 340;
  const M = narrow ? { l: 38, r: 14, t: 20, b: 44 } : { l: 52, r: 28, t: 22, b: 48 };
  return { W, H, M,
    x: (d) => M.l + (Math.min(d, MAXD) / MAXD) * (W - M.l - M.r),
    y: (p) => M.t + (1 - p) * (H - M.t - M.b) };
}
function useNarrow() {
  const q = "(max-width: 640px)";
  return useSyncExternalStore((cb) => { const m = window.matchMedia(q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(q).matches, () => false);
}

const v1 = DEMO.forecasts.visit1, v3 = DEMO.forecasts.visit3;

function path(g: Geo, curve: [number, number][], shift: number) {
  const pts = curve.map(([d, s]) => [d + shift, 1 - s] as const).filter(([d]) => d <= MAXD + 30);
  return pts.map(([d, p], i) => `${i ? "L" : "M"}${g.x(d).toFixed(1)} ${g.y(p).toFixed(1)}`).join(" ");
}
const at = (g: Geo, curve: [number, number][], shift: number) => {
  const last = curve.filter(([d]) => d + shift <= MAXD).at(-1)!;
  return { cx: g.x(last[0] + shift), cy: g.y(1 - last[1]) };
};

function Axes({ g }: { g: Geo }) {
  const s = useS();
  const { W, H, M, x, y } = g;
  return (
    <g className="lp-axes">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={M.l} x2={W - M.r} y1={y(p)} y2={y(p)} className={p === 0 ? "lp-axis" : "lp-grid-line"} />
          <text x={M.l - 8} y={y(p) + 4} textAnchor="end">{Math.round(p * 100)}%</text>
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

// Direct labels sit just inside the plot at each line's end (right-aligned), so nothing spills out of the clip.
function Visit1({ g, ghost = false }: { g: Geo; ghost?: boolean }) {
  const s = useS();
  const n = at(g, v1.nutrition.curve, 0), b = at(g, v1.niv.curve, 0);
  return (
    <g className={ghost ? "lp-ghost" : "lp-curves"}>
      <path className="lp-c-nut" d={path(g, v1.nutrition.curve, 0)} pathLength={1} />
      <path className="lp-c-niv" d={path(g, v1.niv.curve, 0)} pathLength={1} />
      {!ghost && <>
        <text className="lp-end lp-t-nut" x={n.cx - 4} y={n.cy - 10} textAnchor="end">{s("nutritionLine")}</text>
        <text className="lp-end lp-t-niv" x={b.cx - 4} y={b.cy + 20} textAnchor="end">{s("nivLine")}</text>
      </>}
    </g>
  );
}

function Visit3({ g }: { g: Geo }) {
  const s = useS();
  const { x, y } = g;
  // Label the visit-3 breathing curve where it crosses 50%, to the right of the line.
  const half = v3.niv.curve.find(([, sv]) => 1 - sv >= 0.5) ?? v3.niv.curve.at(-1)!;
  const b = { cx: x(half[0] + 180), cy: y(1 - half[1]) };
  return (
    <g>
      <Visit1 g={g} ghost />
      <g className="lp-curves">
        <path className="lp-c-niv" d={path(g, v3.niv.curve, 180)} pathLength={1} />
        <line className="lp-c-nut" x1={x(180)} x2={x(180)} y1={y(0)} y2={y(1)} />
        <circle className="lp-dot-nut" cx={x(180)} cy={y(1)} r={5} />
        <text className="lp-end lp-t-nut" x={x(180) + 10} y={y(1) + 16}>{s("nutritionLine")}</text>
        <text className="lp-end lp-t-nut lp-end-sub" x={x(180) + 10} y={y(1) + 31}>{s("reachedAt")}</text>
        <text className="lp-end lp-t-niv" x={b.cx + 10} y={b.cy + 4}>{s("nivLine")}</text>
      </g>
    </g>
  );
}

function Chart({ which, g }: { which: 1 | 3; g: Geo }) {
  return (
    <svg viewBox={`0 0 ${g.W} ${g.H}`} className="lp-chart" aria-hidden="true">
      <Axes g={g} />
      {which === 1 ? <Visit1 g={g} /> : <Visit3 g={g} />}
    </svg>
  );
}

export default function ForecastFigure() {
  const s = useS();
  const { variant, reduced } = useMotion();
  const [pos, setPos] = useState(50);
  const g = geo(useNarrow());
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
            <BeforeAfter before={<Chart which={1} g={g} />} after={<Chart which={3} g={g} />} label={s("sliderLabel")}
              hint={variant === "bold" && !reduced} onChange={setPos}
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
