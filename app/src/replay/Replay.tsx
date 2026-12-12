import { useEffect, useState } from "react";
import { getForecast } from "../api";
import { months } from "../format";
import type { EventForecast, Forecast, Visit } from "../types";
import "./replay.css";

const STEP_MS = 2200;

/** The forecast made at the visit before this one, to show what moved. */
export function usePrevious(visits: Visit[], upTo: number): Forecast | null {
  const [previous, setPrevious] = useState<Forecast | null>(null);
  useEffect(() => {
    let live = true;
    setPrevious(null);
    if (upTo > 0 && visits.length > upTo) {
      getForecast(visits.slice(0, upTo))
        .then(({ data }) => live && setPrevious(data))
        .catch(() => undefined);
    }
    return () => void (live = false);
  }, [visits, upTo]);
  return previous;
}

function Moved({ label, before, after }: { label: string; before: EventForecast; after: EventForecast }) {
  const show = (f: EventForecast) => (f.p90_days === 0 ? "met" : months(f.median_days));
  const tone = after.median_days < before.median_days ? "sooner" : after.median_days > before.median_days ? "later" : "";
  return (
    <span className="moved">
      {label} <s>{show(before)}</s> → <strong className={tone}>{show(after)}</strong>
    </span>
  );
}

interface Props {
  visits: Visit[];
  upTo: number;
  onChange: (index: number) => void;
  forecast: Forecast | null;
  previous: Forecast | null;
}

export default function Replay({ visits, upTo, onChange, forecast, previous }: Props) {
  const [playing, setPlaying] = useState(false);
  const last = visits.length - 1;

  useEffect(() => {
    if (!playing) return;
    if (upTo >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => onChange(upTo + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, upTo, last, onChange]);

  // Arrow keys step through visits while presenting.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "ArrowRight" && upTo < last) onChange(upTo + 1);
      if (e.key === "ArrowLeft" && upTo > 0) onChange(upTo - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [upTo, last, onChange]);

  const play = () => {
    if (upTo >= last) onChange(0);
    setPlaying(true);
  };
  const start = visits[0].visit_day;
  const current = forecast && forecast.as_of_day === visits[upTo]?.visit_day ? forecast : null;

  return (
    <div className="replay">
      <div className="replay-controls">
        <button className="replay-play" onClick={playing ? () => setPlaying(false) : play} disabled={last === 0}>
          {playing ? "❚❚ Pause" : "▶ Replay"}
        </button>
        <nav aria-label="Visit the forecast is made from">
          {visits.map((v, i) => (
            <button key={v.visit_day} className={i === upTo ? "on" : i < upTo ? "past" : ""}
              onClick={() => { setPlaying(false); onChange(i); }}>
              Visit {i + 1}
              <small>month {Math.round((v.visit_day - start) / 30.44)}</small>
            </button>
          ))}
        </nav>
        <button onClick={() => onChange(upTo + 1)} disabled={upTo >= last}>Add next visit →</button>
      </div>
      <p className="replay-moved" aria-live="polite">
        {current && previous ? (
          <>
            Since visit {upTo}:
            <Moved label="Nutrition" before={previous.nutrition} after={current.nutrition} />
            <Moved label="Breathing" before={previous.niv} after={current.niv} />
            <span className="muted">dashed lines show the previous forecast</span>
          </>
        ) : (
          upTo === 0 && "First visit: add the next one to see the forecast move."
        )}
      </p>
    </div>
  );
}
