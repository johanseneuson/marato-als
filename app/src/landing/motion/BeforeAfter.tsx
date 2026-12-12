import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface Props {
  before: ReactNode;
  after: ReactNode;
  label: string; // accessible name of the range input
  valueText: (pos: number) => string;
  start?: number; // 0..100, share of the figure that shows `before`
  onChange?: (pos: number) => void;
  /** Bold variant: nudge the handle once when the figure first scrolls into view, to show it moves. */
  hint?: boolean;
}

/**
 * Before/after comparison: a native range input sits over the figure, so drag, tap, and arrow keys all work.
 * Its value drives --pos, which clips the `after` layer (clip-path inset) and places the handle.
 */
export default function BeforeAfter({ before, after, label, valueText, start = 50, onChange, hint }: Props) {
  const [pos, setPos] = useState(start);
  const ref = useRef<HTMLDivElement>(null);
  const set = (v: number) => { setPos(v); onChange?.(v); };

  useEffect(() => {
    if (!hint || !ref.current) return;
    let done = false, raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || done) return;
      done = true;
      io.disconnect();
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 1400);
        // out to 28 and back to start, ease-in-out on screen
        const k = t < 0.5 ? t * 2 : (1 - t) * 2;
        const e2 = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        setPos(start - (start - 28) * e2);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [hint, start]);

  return (
    <div className="lp-ba" ref={ref} style={{ "--pos": `${pos}%` } as CSSProperties}>
      <div className="lp-ba-layer lp-ba-before">{before}</div>
      <div className="lp-ba-layer lp-ba-after" aria-hidden="true">{after}</div>
      <div className="lp-ba-handle" aria-hidden="true"><span /></div>
      <input className="lp-ba-range" type="range" min={0} max={100} step={1} value={Math.round(pos)}
        aria-label={label} aria-valuetext={valueText(pos)}
        onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}
