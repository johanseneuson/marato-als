import { useRef } from "react";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import { CITES } from "../sources";
import { useS } from "../strings";

export default function Problem() {
  const s = useS();
  const { variant } = useMotion();
  const root = useRef<HTMLElement>(null);

  // Bold only: the sourced claims come into full ink one by one as the reader reaches them.
  useGSAP(() => {
    if (variant !== "bold") return;
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.utils.toArray<HTMLElement>(".lp-claim").forEach((el) => {
        gsap.fromTo(el, { opacity: 0.28 }, { opacity: 1, ease: "none",
          scrollTrigger: { trigger: el, start: "top 85%", end: "top 55%", scrub: true } });
      });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-problem" ref={root} aria-labelledby="problem-h">
      <div className="lp-wrap lp-grid">
        <div className="lp-col-text">
          <h2 id="problem-h" className="lp-h2">{s("problemH")}</h2>
          <p className="lp-prose">{s("problemP1")}</p>
          <p className="lp-prose">{s("problemP2")}</p>
        </div>
        <ul className="lp-claims">
          <li className="lp-claim">
            <p>{s("claimEan1")}</p>
            <cite>{CITES.ean2024}</cite>
          </li>
          <li className="lp-claim">
            <p>{s("claimEan2")}</p>
            <cite>{CITES.ean2024}</cite>
          </li>
          <li className="lp-claim">
            <p>{s("claimLizio")}</p>
            <cite>{CITES.lizio2026}</cite>
          </li>
        </ul>
      </div>
    </section>
  );
}
