import { Component, lazy, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { fill, localeOf, useLang } from "../../i18n";
import { gsap, MQ, ScrollTrigger, useGSAP } from "../motion/gsap";
import { useInView } from "../motion/useInView";
import { useMotion } from "../motion/variant";
import Provenance from "../motion/Provenance";
import { COHORT } from "../sources";
import { useS } from "../strings";
import TopBar from "./TopBar";
import type { CloudDrive } from "./NeuronCloud";

const NeuronCloud = lazy(() => import("./NeuronCloud"));

// No WebGL: the headline still reads on the dark ground; the figure is simply absent.
class GLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const STILL = 0.36; // the static frame under reduced motion: partly dimmed

export default function Hero() {
  const s = useS();
  const lang = useLang();
  const { variant, reduced, paused, setPaused } = useMotion();
  const bold = variant === "bold";
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root, "100px");

  const drive = useMemo<CloudDrive>(() => ({
    progress: { current: reduced ? STILL : 0.02 },
    pointer: { current: [0, 0] },
    pulse: reduced ? 0 : bold ? 1 : 0.55,
    period: bold ? 3.2 : 7,
  }), [bold, reduced]);

  // Calm: function is lost slowly over ~30 s, then holds (it never "recovers"). Bold: scroll drives it.
  useEffect(() => {
    if (reduced) { drive.progress.current = STILL; return; }
    if (bold) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!paused) drive.progress.current = Math.min(0.55, drive.progress.current + dt * 0.018);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bold, reduced, paused, drive]);

  // Pointer parallax input (fine pointers only), -1..1.
  useEffect(() => {
    if (reduced || !window.matchMedia(MQ.fine).matches) return;
    const onMove = (e: PointerEvent) => {
      drive.pointer.current = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduced, drive]);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      // One entrance on load: lines rise from 0.96 scale/opacity 0 (bold staggers by line).
      gsap.from(".lp-hero [data-enter]", {
        opacity: 0, y: bold ? 18 : 0, duration: bold ? 0.9 : 0.6, ease: "lpOut", stagger: bold ? 0.07 : 0.04, delay: 0.1,
      });
      if (bold) {
        ScrollTrigger.create({
          trigger: root.current, start: "top top", end: "bottom top", scrub: true,
          onUpdate: (st) => { drive.progress.current = 0.04 + st.progress * 0.62; },
        });
        gsap.to(".lp-hero-copy", { yPercent: -8, opacity: 0.2, ease: "none",
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true } });
      }
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [bold] });

  const n = COHORT.patients.toLocaleString(localeOf(lang));
  const [before, after] = s("heroFact").split("{n}");

  return (
    <header className="lp-hero" ref={root}>
      <GLBoundary>
        <Suspense fallback={null}>
          <NeuronCloud drive={drive} run={inView && !paused} still={reduced} label={s("heroCanvas")} />
        </Suspense>
      </GLBoundary>
      <TopBar />
      <div className="lp-wrap lp-hero-copy">
        <h1 className="lp-display">
          <span className="lp-h1a" data-enter>{s("h1a")}</span>{" "}
          <span className="lp-h1b" data-enter>{s("h1b")}</span>
        </h1>
        <div className="lp-hero-foot">
          <p className="lp-lede" data-enter>{s("lede")}</p>
          <div className="lp-actions" data-enter>
            <a className="lp-btn lp-btn-light" href="/">{s("openDashboard")}</a>
            <a className="lp-btn lp-btn-ghost-light" href="/necksense/">{s("tryNeck")}</a>
          </div>
          <p className="lp-fact" data-enter>
            {before}
            <Provenance prov={COHORT.prov} label={fill(s("heroFact"), { n })}>{n}</Provenance>
            {after}
          </p>
        </div>
      </div>
      {!reduced && (
        <button type="button" className="lp-pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          <span aria-hidden="true" className={paused ? "lp-ico-play" : "lp-ico-pause"} />
          {paused ? s("play") : s("pause")}
        </button>
      )}
    </header>
  );
}
