import { LANGS, setLang, useLang, useT } from "../i18n";

/** CA / ES / EN switch. Defaults to Catalan and saves the choice in this browser. */
export default function HeaderLang() {
  const lang = useLang();
  const t = useT();
  return (
    <div className="seg" role="group" aria-label={t("language")}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" lang={l.code} title={l.name} aria-label={l.name}
          aria-pressed={l.code === lang} onClick={() => setLang(l.code)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
