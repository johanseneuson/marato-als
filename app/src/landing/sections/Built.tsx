import { useRef } from "react";
import { fill, localeOf, useLang } from "../../i18n";
import { gsap, MQ, useGSAP } from "../motion/gsap";
import { useMotion } from "../motion/variant";
import { BUILD } from "../sources";
import { useS } from "../strings";

const TZ = "Europe/Madrid";

/** The team and its agents, with the counts taken from GitHub at build time and every merge on a time strip. */
export default function Built() {
  const s = useS();
  const lang = useLang();
  const { variant } = useMotion();
  const root = useRef<HTMLElement>(null);
  const loc = localeOf(lang);
  const times = BUILD.merged_at_utc.map((t) => Date.parse(t));
  const t0 = times[0], t1 = Date.parse(BUILD.as_of_utc);
  const fmtTime = (t: number) => new Date(t).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  const when = new Date(t1).toLocaleString(loc, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: TZ });

  useGSAP(() => {
    if (variant !== "bold") return;
    const mm = gsap.matchMedia();
    mm.add(MQ.motion, () => {
      gsap.from(".lp-merge", { scaleY: 0, transformOrigin: "50% 100%", ease: "none", stagger: 0.02,
        scrollTrigger: { trigger: ".lp-merges", start: "top 85%", end: "top 45%", scrub: true } });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [variant] });

  return (
    <section className="lp-sec lp-built" ref={root} aria-labelledby="built-h">
      <div className="lp-wrap lp-grid">
        <div className="lp-col-text">
          <h2 id="built-h" className="lp-h2">{s("builtH")}</h2>
          <p className="lp-prose">{s("builtP")}</p>
        </div>
        <div className="lp-built-figs">
          <p className="lp-counts">
            <span><b>{BUILD.tickets}</b> {s("builtTickets")}</span>
            <span><b>{BUILD.merged_prs}</b> {s("builtPrs")}</span>
            <span><b>{BUILD.questions_to_humans}</b> {s("builtQuestions")}</span>
          </p>
          <div className="lp-merges" role="img" aria-label={`${BUILD.merged_prs} ${s("builtPrs")}, ${fmtTime(t0)}–${fmtTime(t1)}`}>
            {times.map((t, i) => (
              <span key={i} className="lp-merge" style={{ left: `${((t - t0) / (t1 - t0)) * 100}%` }} />
            ))}
          </div>
          <p className="lp-merges-axis" aria-hidden="true"><span>{fmtTime(t0)}</span><span>{fmtTime(t1)}</span></p>
          <p className="lp-note">{fill(s("builtAsOf"), { when })} {s("builtRule")}</p>
        </div>
      </div>
    </section>
  );
}
