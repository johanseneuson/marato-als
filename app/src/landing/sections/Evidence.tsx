import { useRef } from "react";
import { fill, localeOf, useLang } from "../../i18n";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import Provenance from "../motion/Provenance";
import { COHORT, DUMBBELLS, WHICH_FIRST } from "../sources";
import { useS } from "../strings";

// One scale for every row so the gaps compare honestly.
const LO = 0.65, HI = 0.85;
const pct = (v: number) => `${((v - LO) / (HI - LO)) * 100}%`;
const LO2 = 0.5, HI2 = 1;
const pct2 = (v: number) => `${((v - LO2) / (HI2 - LO2)) * 100}%`;

export default function Evidence() {
  const s = useS();
  const lang = useLang();
  const { variant } = useMotion();
  const root = useRef<HTMLElement>(null);
  const num = (v: number, d = 2) => v.toLocaleString(localeOf(lang), { minimumFractionDigits: d, maximumFractionDigits: d });
  const [pa, pb, pc] = s("evidenceP").split(/\{patients\}|\{visits\}/);

  // Bold: each bar grows from the predict-once value to the updated one as the row is reached.
  useGSAP(() => {
    if (variant !== "bold") return;
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.utils.toArray<HTMLElement>(".lp-db-row").forEach((row) => {
        gsap.from(row.querySelectorAll(".lp-db-bar, .lp-db-to"), {
          scaleX: 0, transformOrigin: "left center", ease: "none",
          scrollTrigger: { trigger: row, start: "top 85%", end: "top 60%", scrub: true },
        });
      });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-evidence" ref={root} aria-labelledby="evidence-h">
      <div className="lp-wrap">
        <div className="lp-grid">
          <div className="lp-col-text">
            <h2 id="evidence-h" className="lp-h2">{s("evidenceH")}</h2>
            <p className="lp-prose">
              {pa}
              <Provenance prov={COHORT.prov} label={`${COHORT.patients} ${s("provReal")}`}>{COHORT.patients.toLocaleString(localeOf(lang))}</Provenance>
              {pb}
              <Provenance prov={COHORT.prov} label={`${COHORT.visits}`}>{COHORT.visits.toLocaleString(localeOf(lang))}</Provenance>
              {pc}
            </p>
          </div>
        </div>
        <figure className="lp-fig lp-db">
          <figcaption className="lp-fig-head">
            <span className="lp-fig-title">{s("evidenceFig")}</span>
            <span className="lp-fig-help">{s("cIndexHelp")}</span>
          </figcaption>
          <div className="lp-db-scale" aria-hidden="true">
            {[0.65, 0.7, 0.75, 0.8, 0.85].map((v) => <span key={v} style={{ left: pct(v) }}>{num(v)}</span>)}
          </div>
          <ul className="lp-db-rows">
            {DUMBBELLS.map((d, i) => (
              <li key={d.key} className={`lp-db-row lp-db-${d.outcome}`}>
                <span className="lp-db-label">{s(d.key)}</span>
                <span className="lp-db-track">
                  <span className="lp-db-bar" style={{ left: pct(d.from), width: `calc(${pct(d.to)} - ${pct(d.from)})` }} />
                  <span className="lp-db-from" style={{ left: pct(d.from) }}>
                    <Provenance prov={d.prov} label={`${s(d.key)}, ${d.legend === "once" ? s("legendOnce") : s("legendV1")}: ${num(d.from)}`}>{num(d.from)}</Provenance>
                  </span>
                  <span className="lp-db-to" style={{ left: pct(d.to) }}>
                    <Provenance prov={d.prov} label={`${s(d.key)}, ${d.legend === "once" ? s("legendUpdated") : s("legendV3")}: ${num(d.to)}`}>{num(d.to)}</Provenance>
                  </span>
                </span>
                {i % 2 === 0 && <span className="lp-db-legend">
                  <span><i className="lp-db-key-from" />{d.legend === "once" ? s("legendOnce") : s("legendV1")}</span>
                  <span><i className="lp-db-key-to" />{d.legend === "once" ? s("legendUpdated") : s("legendV3")}</span>
                </span>}
              </li>
            ))}
          </ul>
        </figure>
        <div className="lp-grid lp-wf">
          <div className="lp-col-text">
            <h3 className="lp-h3">{s("whichFirstH")}</h3>
            <p className="lp-prose">
              {fill(s("whichFirstBody"), { auc: num(WHICH_FIRST.auc), lo: num(WHICH_FIRST.lo), hi: num(WHICH_FIRST.hi),
                pred: num(WHICH_FIRST.pred, 1), obs: num(WHICH_FIRST.obs, 1) })}
            </p>
          </div>
          <div className="lp-wf-fig" aria-hidden="true">
            <span className="lp-wf-track">
              <span className="lp-wf-ci" style={{ left: pct2(WHICH_FIRST.lo), width: `calc(${pct2(WHICH_FIRST.hi)} - ${pct2(WHICH_FIRST.lo)})` }} />
              <span className="lp-wf-pt" style={{ left: pct2(WHICH_FIRST.auc) }} />
              <span className="lp-wf-chance" style={{ left: pct2(0.5) }}>{num(0.5, 1)}</span>
              <span className="lp-wf-end" style={{ left: "100%" }}>{num(1, 1)}</span>
            </span>
          </div>
          <p className="lp-source lp-wf-src">
            <Provenance prov={WHICH_FIRST.prov} label={`AUC ${num(WHICH_FIRST.auc)}`}>AUC {num(WHICH_FIRST.auc)} ({num(WHICH_FIRST.lo)}–{num(WHICH_FIRST.hi)})</Provenance>
          </p>
        </div>
        <p className="lp-note lp-evidence-foot">{s("evidenceCaveat")} {s("seeValidation")} <a className="lp-link" href="/#tauler">{s("openDashboard")}</a></p>
      </div>
    </section>
  );
}
