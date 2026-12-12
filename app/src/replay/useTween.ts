import { useEffect, useRef, useState } from "react";
import type { EventForecast, Forecast } from "../types";

const MS = 520;

const valueAt = (curve: number[][], day: number) => {
  if (curve.length <= 1) return curve[0]?.[1] ?? 0;
  if (day <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [d0, s0] = curve[i - 1], [d1, s1] = curve[i];
    if (day <= d1) return s0 + ((s1 - s0) * (day - d0)) / (d1 - d0);
  }
  return curve[curve.length - 1][1];
};

const lerp = (x: number, y: number, t: number) => x + (y - x) * t;

function mix(a: EventForecast, b: EventForecast, t: number): EventForecast {
  if (t >= 1) return b;
  const aMet = a.p90_days === 0 || a.curve.length <= 1;
  const bMet = b.p90_days === 0 || b.curve.length <= 1;
  if (aMet && bMet) return b;
  const refCurve = bMet ? a.curve : b.curve;
  return {
    median_days: lerp(a.median_days, b.median_days, t),
    p10_days: lerp(a.p10_days, b.p10_days, t),
    p90_days: Math.max(1, lerp(a.p90_days, b.p90_days, t)),
    curve: refCurve.map(([d]) => [d, lerp(aMet ? 0 : valueAt(a.curve, d), bMet ? 0 : valueAt(b.curve, d), t)]),
  };
}

/** Smoothly glides curves, act_before_day, p_resp_first, and ranges from the last forecast to the new one. */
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
      // Smooth cubic ease-in-out
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const next: Forecast =
        t >= 1
          ? target
          : {
              ...target,
              act_before_day: lerp(start.act_before_day, target.act_before_day, eased),
              p_resp_first: lerp(start.p_resp_first, target.p_resp_first, eased),
              nutrition: mix(start.nutrition, target.nutrition, eased),
              niv: mix(start.niv, target.niv, eased),
            };
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}
