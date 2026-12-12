import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { gsap, MQ, ScrollTrigger, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import { useS } from "../strings";
import Anatomy from "./Anatomy";

/**
 * Layered anatomy that separates as you scroll: the one scroll-driven explanation on the calm page.
 * Wide screens pin the stage; narrow ones scrub as it passes. Reduced motion shows the separated state.
 */
type Sys = "bulbar" | "resp";

export default function Exploded() {
  const s = useS();
  const { variant, reduced } = useMotion();
  const root = useRef<HTMLElement>(null);
  // Selection: pointing at or focusing one system keeps it in full ink and steps the other down.
  const [focus, setFocus] = useState<Sys | null>(null);
  const fine = () => window.matchMedia(MQ.fine).matches;
  const sysOf = (e: RPointerEvent) =>
    (e.target as Element).closest(".lp-anat-bulbar") ? "bulbar" : (e.target as Element).closest(".lp-anat-resp") ? "resp" : null;
  const select = (sys: Sys) => ({
    tabIndex: 0,
    onPointerEnter: () => { if (fine()) setFocus(sys); },
    onPointerLeave: () => { if (fine()) setFocus(null); },
    onFocus: () => setFocus(sys), // a tap focuses it too, so touch selects without a separate handler
    onBlur: () => setFocus(null),
  });

  useGSAP(() => {
    const q = gsap.utils.selector(root);
    const end = { bulbar: { x: -170, y: -30 }, resp: { x: 170, y: 30 } };
    const mm = gsap.matchMedia();

    mm.add(MQ.reduce, () => {
      gsap.set(q(".lp-anat-bulbar"), end.bulbar);
      gsap.set(q(".lp-anat-resp"), end.resp);
      gsap.set(q(".lp-anat-base"), { opacity: 0.2 });
      gsap.set(q(".lp-anat-labels"), { opacity: 1 });
      gsap.set(q(".lp-layer"), { opacity: 1 });
    });

    const build = (scrollTrigger: ScrollTrigger.Vars, dimLegend: boolean) => {
      const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger });
      // On the pinned (wide) layout each threshold comes into full ink as its layer separates.
      if (dimLegend) tl.fromTo(q(".lp-layer"), { opacity: 0.35 }, { opacity: 0.35, duration: 0.1 }, 0);
      tl.to(q(".lp-anat-base"), { opacity: 0.2, duration: 0.5 }, 0.1)
        .to(q(".lp-anat-bulbar"), { ...end.bulbar, duration: 0.6, ease: "power2.inOut" }, 0.1)
        .to(q(".lp-anat-resp"), { ...end.resp, duration: 0.6, ease: "power2.inOut" }, 0.18)
        .to(q(".lp-anat-bulbar .lp-anat-labels"), { opacity: 1, duration: 0.15 }, 0.55)
        .to(q(".lp-anat-resp .lp-anat-labels"), { opacity: 1, duration: 0.15 }, 0.62)
        .to(q(".lp-layer-bulbar"), { opacity: 1, duration: 0.15 }, 0.55)
        .to(q(".lp-layer-resp"), { opacity: 1, duration: 0.15 }, 0.62)
        .to({}, { duration: 0.2 });
      if (variant === "bold") {
        // A little depth while separating: the layers drift at different rates.
        tl.fromTo(q(".lp-anat"), { scale: 0.96 }, { scale: 1, duration: 0.8, transformOrigin: "50% 50%" }, 0);
      }
      return tl;
    };

    mm.add(`${MQ.motion} and ${MQ.wide}`, () => {
      build({ trigger: q(".lp-exploded-stage")[0], start: "top top", end: "+=130%", scrub: variant === "bold" ? 0.6 : true, pin: true, anticipatePin: 1 }, true);
    });
    mm.add(`${MQ.motion} and (max-width: 899.98px)`, () => {
      build({ trigger: q(".lp-anat")[0], start: "top 75%", end: "bottom 45%", scrub: true }, false);
    });

    // Bold, fine pointers: layers lean a few pixels towards the pointer (no tilt).
    if (variant === "bold") {
      mm.add(`${MQ.motion} and ${MQ.fine}`, () => {
        const el = root.current!;
        const xb = gsap.quickTo(q(".lp-anat-wrap")[0], "x", { duration: 0.6, ease: "power3" });
        const yb = gsap.quickTo(q(".lp-anat-wrap")[0], "y", { duration: 0.6, ease: "power3" });
        const onMove = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          xb(((e.clientX - r.left) / r.width - 0.5) * 10);
          yb(((e.clientY - r.top) / r.height - 0.5) * 8);
        };
        el.addEventListener("pointermove", onMove);
        return () => el.removeEventListener("pointermove", onMove);
      });
    }
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-exploded" ref={root} aria-labelledby="exploded-h" data-focus={focus ?? undefined}>
      <div className="lp-exploded-stage">
        <div className="lp-wrap lp-grid lp-exploded-grid">
          <div className="lp-col-text">
            <h2 id="exploded-h" className="lp-h2">{s("explodedH")}</h2>
            <p className="lp-prose">{s("explodedP")}</p>
            <dl className="lp-layers">
              <div className="lp-layer lp-layer-bulbar" {...select("bulbar")}>
                <dt><span className="lp-swatch" aria-hidden="true" />{s("layerBulbarName")}<small>{s("layerBulbarParts")}</small></dt>
                <dd><b>{s("layerBulbarOut")}</b>{s("layerBulbarRule")}</dd>
              </div>
              <div className="lp-layer lp-layer-resp" {...select("resp")}>
                <dt><span className="lp-swatch" aria-hidden="true" />{s("layerRespName")}<small>{s("layerRespParts")}</small></dt>
                <dd><b>{s("layerRespOut")}</b>{s("layerRespRule")}</dd>
              </div>
            </dl>
            <p className="lp-note">{s("proxyNote")}</p>
            {!reduced && <p className="lp-hint" aria-hidden="true">{s("explodedHint")}</p>}
          </div>
          <div className="lp-anat-wrap"
            onPointerMove={(e) => { if (fine()) { const sys = sysOf(e); if (sys !== focus) setFocus(sys); } }}
            onPointerLeave={() => { if (fine()) setFocus(null); }}>
            <Anatomy />
          </div>
        </div>
      </div>
    </section>
  );
}
