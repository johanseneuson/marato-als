import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import BrandMark from "../components/BrandMark";
import HeaderLang from "../components/HeaderLang";
import type { CloudDrive } from "../landing/sections/NeuronCloud";
import { useHomeT } from "./strings";

const NeuronCloud = lazy(() => import("../landing/sections/NeuronCloud"));

// Without WebGL the words still stand; the figure is simply absent.
class GLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

// Two firing cycles when idle (~9.5 s), then a smooth fade-out into #pacients.
const HOLD_MS = 9500;
const EXIT_MS = 420;

export default function Splash({ onDone }: { onDone: () => void }) {
  const h = useHomeT();
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drive = useMemo<CloudDrive>(() => ({
    progress: { current: still ? 0.02 : 0.02 },
    pointer: { current: [0, 0] },
    pulse: still ? 0 : 0.85,
    period: 4.6,
    speed: 1,
    frame: "splash",
  }), [still]);

  const leave = useMemo(() => {
    let fired = false;
    return () => {
      if (fired) return;
      fired = true;
      if (still) {
        onDone();
        return;
      }
      setLeaving(true);
      window.setTimeout(onDone, EXIT_MS);
    };
  }, [onDone, still]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    if (still) return () => cancelAnimationFrame(id);
    const t = window.setTimeout(leave, HOLD_MS);
    return () => { cancelAnimationFrame(id); window.clearTimeout(t); };
  }, [leave, still]);

  useEffect(() => {
    if (still || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      drive.pointer.current = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [still, drive]);

  return (
    <div className={`splash${shown ? " in" : ""}${leaving ? " out" : ""}`}>
      <GLBoundary>
        <Suspense fallback={null}>
          <NeuronCloud drive={drive} run still={still} label={h("canvas")} />
        </Suspense>
      </GLBoundary>
      <div className="splash-top">
        <HeaderLang />
        <button type="button" className="splash-skip" onClick={leave}>{h("skip")}</button>
      </div>
      <main className="splash-copy">
        <h1 className="splash-word">
          <BrandMark className="splash-mark" />
          ALS Compass
        </h1>
        <p className="splash-q">{h("splashQ")}</p>
        <p className="splash-line">{h("splashLine")}</p>
        <button type="button" className="btn btn-primary splash-go" onClick={leave}>{h("enter")}</button>
      </main>
    </div>
  );
}
