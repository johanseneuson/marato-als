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

// One firing cycle (dendrites → soma → saltatory axon → muscle) takes about 4.2 s at speed 1, then the page moves on.
const HOLD_MS = 6200;

export default function Splash({ onDone }: { onDone: () => void }) {
  const h = useHomeT();
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [shown, setShown] = useState(false);
  const drive = useMemo<CloudDrive>(() => ({
    progress: { current: still ? 0.02 : 0.02 },
    pointer: { current: [0, 0] },
    pulse: still ? 0 : 0.85,
    period: 4.6,
    speed: 1,
    frame: "splash",
  }), [still]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    if (still) return () => cancelAnimationFrame(id);
    const t = window.setTimeout(onDone, HOLD_MS);
    return () => { cancelAnimationFrame(id); window.clearTimeout(t); };
  }, [onDone, still]);

  useEffect(() => {
    if (still || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      drive.pointer.current = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [still, drive]);

  return (
    <div className={`splash${shown ? " in" : ""}`}>
      <GLBoundary>
        <Suspense fallback={null}>
          <NeuronCloud drive={drive} run still={still} label={h("canvas")} />
        </Suspense>
      </GLBoundary>
      <div className="splash-top">
        <HeaderLang />
        <button type="button" className="splash-skip" onClick={onDone}>{h("skip")}</button>
      </div>
      <main className="splash-copy">
        <h1 className="splash-word">
          <BrandMark className="splash-mark" />
          ALS Compass
        </h1>
        <p className="splash-q">{h("splashQ")}</p>
        <p className="splash-line">{h("splashLine")}</p>
        <button type="button" className="btn btn-primary splash-go" onClick={onDone}>{h("enter")}</button>
      </main>
    </div>
  );
}
