import { LANGS, setLang, useLang } from "../../i18n";
import { useS } from "../strings";
import BrandMark from "../../components/BrandMark";

/** Brand, research-prototype label, language and the one main link. Sits on the dark hero. */
export default function TopBar() {
  const s = useS();
  const lang = useLang();
  return (
    <div className="lp-wrap lp-top">
      <a className="lp-skip" href="#main">{s("skip")}</a>
      <p className="lp-brand">
        <BrandMark />
        ALS Compass
      </p>
      <p className="lp-proto">{s("proto")}</p>
      <div className="lp-top-right">
        <div className="lp-lang" role="group" aria-label={s("language")}>
          {LANGS.map((l) => (
            <button key={l.code} type="button" lang={l.code} aria-pressed={lang === l.code} title={l.name}
              aria-label={l.name} onClick={() => setLang(l.code)}>{l.label}</button>
          ))}
        </div>
        <a className="lp-top-link" href="/#tauler">{s("openDashboard")}</a>
      </div>
    </div>
  );
}
