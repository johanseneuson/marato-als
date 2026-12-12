import { LANGS, type Lang, setLang, useLang, useT } from "../i18n";
import "./HeaderLang.css";

function Flag({ code }: { code: Lang }) {
  if (code === "ca") {
    // Senyera (Catalan flag: 4 red stripes on gold)
    return (
      <svg viewBox="0 0 27 18" className="lang-flag" aria-hidden="true">
        <rect width="27" height="18" fill="#fcdd09" />
        <rect y="2" width="27" height="2" fill="#da121a" />
        <rect y="6" width="27" height="2" fill="#da121a" />
        <rect y="10" width="27" height="2" fill="#da121a" />
        <rect y="14" width="27" height="2" fill="#da121a" />
      </svg>
    );
  }
  if (code === "es") {
    // Spanish flag (red-yellow-red with crest mark)
    return (
      <svg viewBox="0 0 27 18" className="lang-flag" aria-hidden="true">
        <rect width="27" height="18" fill="#aa151b" />
        <rect y="4.5" width="27" height="9" fill="#f1bf00" />
        <rect x="6.5" y="6.8" width="3.2" height="4.4" rx="0.6" fill="#aa151b" />
      </svg>
    );
  }
  // UK Union Jack for English
  return (
    <svg viewBox="0 0 27 18" className="lang-flag" aria-hidden="true">
      <rect width="27" height="18" fill="#012169" />
      <path d="M0 0 L27 18 M27 0 L0 18" stroke="#ffffff" strokeWidth="3.2" />
      <path d="M0 0 L27 18 M27 0 L0 18" stroke="#c8102e" strokeWidth="1.6" />
      <path d="M13.5 0 V18 M0 9 H27" stroke="#ffffff" strokeWidth="5" />
      <path d="M13.5 0 V18 M0 9 H27" stroke="#c8102e" strokeWidth="3" />
    </svg>
  );
}

/** CA · ES · EN flag switch. Defaults to Catalan and saves the choice in this browser. */
export default function HeaderLang() {
  const lang = useLang();
  const t = useT();
  return (
    <div className="lang-switch" role="group" aria-label={t("language")}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          title={l.name}
          aria-label={l.name}
          aria-pressed={l.code === lang}
          className={l.code === lang ? "on" : ""}
          onClick={() => setLang(l.code)}
        >
          <Flag code={l.code} />
        </button>
      ))}
    </div>
  );
}
