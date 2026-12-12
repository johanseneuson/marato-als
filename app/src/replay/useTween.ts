import { useEffect, useRef, useState } from "react";
import type { EventForecast, Forecast } from "../types";

const MS = 700;

const valueAt = (curve: number[][], day: number) => {
  for (let i = 1; i < curve.length; i++) {
    const [d0, s0] = curve[i - 1], [d1, s1] = curve[i];
    if (day <= d1) return s0 + ((s1 - s0) * (day - d0)) / (d1 - d0);
  }
  return curve[curve.length - 1][1];
};

function mix(a: EventForecast, b: EventForecast, t: number): EventForecast {
  if (a.p90_days === 0 || b.p90_days === 0) return b; // "already met" is a state, not something to glide into
  const num = (x: number, y: number) => x + (y - x) * t;
  return {
    median_days: num(a.median_days, b.median_days),
    p10_days: num(a.p10_days, b.p10_days),
    p90_days: num(a.p90_days, b.p90_days),
    curve: b.curve.map(([d, s]) => [d, num(valueAt(a.curve, d), s)]),
  };
}

/** Glides the curves and ranges from the last forecast to the new one. */
export function useTween(target: Forecast | null): Forecast | null {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (!target || !start || start.patient_id !== target.patient_id ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    let begun: number | null = null;
    const tick = (now: number) => {
      begun ??= now;
      const t = Math.min((now - begun) / MS, 1);
      const eased = 1 - (1 - t) ** 3;
      const next = { ...target, nutrition: mix(start.nutrition, target.nutrition, eased), niv: mix(start.niv, target.niv, eased) };
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}
