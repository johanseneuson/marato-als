import { useEffect, useState } from "react";
import { getForecast } from "../api";
import { fill, localeOf, monthsIn, useLang, useT } from "../i18n";
import type { EventForecast, Forecast, Visit } from "../types";
import "./replay.css";

const STEP_MS = 2200;
const DAY_MS = 86_400_000;

/** Format a clean illustrative calendar date for each visit (anchored so the latest visit is today). */
function visitDateLabel(visitDay: number, lastDay: number, lang: "en" | "es" | "ca") {
  const anchor = new Date();
  const d = new Date(anchor.getTime() - (lastDay - visitDay) * DAY_MS);
  return new Intl.DateTimeFormat(localeOf(lang), { day: "numeric", month: "short", year: "numeric" }).format(d);
}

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
  const lang = useLang();
  const t = useT();
  const show = (f: EventForecast) => (f.p90_days === 0 ? t("met") : monthsIn(lang, f.median_days));
  const tone = after.median_days < before.median_days ? "sooner" : after.median_days > before.median_days ? "later" : "";
  return (
    <span className="moved">
      {label} <span className="replay-prev">{show(before)}</span> → <strong className={tone}>{show(after)}</strong>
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
  const lang = useLang();
  const t = useT();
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
  const lastDay = visits[last]?.visit_day ?? 0;
  const current = forecast && forecast.as_of_day === visits[upTo]?.visit_day ? forecast : null;

  return (
    <div className="replay">
      <div className="replay-controls">
        <button
          type="button"
          className="replay-play"
          onClick={playing ? () => setPlaying(false) : play}
          disabled={last === 0}
          aria-label={playing ? t("pause") : t("replay")}
          title={playing ? t("pause") : t("replay")}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <nav className="replay-seg" aria-label={t("visitNavAria")}>
          {visits.map((v, i) => (
            <button
              key={v.visit_day}
              type="button"
              className={i === upTo ? "on" : i < upTo ? "past" : ""}
              onClick={() => {
                setPlaying(false);
                onChange(i);
              }}
            >
              {fill(t("visitN"), { n: i + 1 })}
              <span className="replay-mo"> · {visitDateLabel(v.visit_day, lastDay, lang)}</span>
            </button>
          ))}
        </nav>
      </div>
      {current && previous && (
        <div className="replay-moved" aria-live="polite">
          <Moved label={t("nutritionShort")} before={previous.nutrition} after={current.nutrition} />
          <Moved label={t("breathingShort")} before={previous.niv} after={current.niv} />
        </div>
      )}
    </div>
  );
}
