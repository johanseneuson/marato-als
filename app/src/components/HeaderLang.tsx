import { LANGS, setLang, useLang, useT } from "../i18n";
import "./HeaderLang.css";

/** CA · ES · EN switch. The choice is saved in this browser and also sets the language of the forecast notes. */
export default function HeaderLang() {
  const lang = useLang();
  const t = useT();
  return (
    <div className="lang-switch" role="group" aria-label={t("language")}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" lang={l.code} title={l.name} aria-pressed={l.code === lang}
          className={l.code === lang ? "on" : ""} onClick={() => setLang(l.code)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
