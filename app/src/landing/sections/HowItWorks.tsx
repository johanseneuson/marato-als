import { useRef } from "react";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import { useS } from "../strings";
import type { LKey } from "../strings";

const STEPS: { h: LKey; b: LKey; lane?: "split" }[] = [
  { h: "stepVisit", b: "stepVisitBody" },
  { h: "stepModels", b: "stepModelsBody", lane: "split" },
  { h: "stepCurves", b: "stepCurvesBody", lane: "split" },
  { h: "stepFirst", b: "stepFirstBody" },
  { h: "stepDate", b: "stepDateBody" },
  { h: "stepNotes", b: "stepNotesBody" },
];

/** The pipeline, in order. The track fills as you scroll and each step comes into full ink as it is reached. */
export default function HowItWorks() {
  const s = useS();
  const { variant, paused } = useMotion();
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      const tl = gsap.timeline({ defaults: { ease: "none" },
        scrollTrigger: { trigger: ".lp-steps", start: "top 80%", end: "bottom 60%", scrub: variant === "bold" ? 0.5 : true } });
      tl.from(".lp-steps-fill", { scaleX: 0, scaleY: 0, duration: 1 }, 0);
      gsap.utils.toArray<HTMLElement>(".lp-step").forEach((el, i) => {
        tl.fromTo(el, { opacity: 0.3 }, { opacity: 1, duration: 0.12 }, i * 0.16);
      });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-how" ref={root} aria-labelledby="how-h">
      <div className="lp-wrap">
        <h2 id="how-h" className="lp-h2">{s("howH")}</h2>
        <div className={`lp-steps-wrap${variant === "bold" && !paused ? " lp-pulsing" : ""}`}>
          <span className="lp-steps-track" aria-hidden="true"><span className="lp-steps-fill" /></span>
          {variant === "bold" && <span className="lp-pulses" aria-hidden="true"><i /><i /></span>}
          <ol className="lp-steps">
            {STEPS.map((st, i) => (
              <li key={st.h} className={`lp-step${st.lane ? " lp-step-split" : ""}`}>
                <span className="lp-step-dot" aria-hidden="true" />
                <span className="lp-step-n" aria-hidden="true">{i + 1}</span>
                <h3>{s(st.h)}</h3>
                <p>{s(st.b)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
