import { useMotion } from "../motion/variant";
import DitherBand from "../motion/DitherBand";
import { useS } from "../strings";

export default function Limits() {
  const s = useS();
  const { variant } = useMotion();
  return (
    <>
      <section className="lp-sec lp-limits" aria-labelledby="limits-h">
        <div className="lp-wrap lp-grid">
          <h2 id="limits-h" className="lp-h2 lp-col-head">{s("limitsH")}</h2>
          <ul className="lp-limit-list lp-col-body">
            {(["limit1", "limit2", "limit3", "limit4", "limit5"] as const).map((k) => <li key={k}>{s(k)}</li>)}
          </ul>
        </div>
      </section>
      <DitherBand from="var(--lp-paper)" to="var(--lp-night)" height={variant === "bold" ? 200 : 140} />
      <footer className="lp-footer">
        <div className="lp-wrap lp-foot-grid">
          <p className="lp-brand">
            <span className="lp-mark" aria-hidden="true"><i /><i /></span>
            ALS Compass
          </p>
          <div className="lp-foot-text">
            <p>{s("footChallenge")} <span lang="ca">“{s("footChallengeTitle")}”</span></p>
            <p>{s("footData")}</p>
            <p>{s("proto")}.</p>
          </div>
          <ul className="lp-foot-links">
            <li><a className="lp-link" href="/#tauler">{s("openDashboard")}</a></li>
            <li><a className="lp-link" href="/necksense/">{s("tryNeck")}</a></li>
          </ul>
        </div>
      </footer>
    </>
  );
}
