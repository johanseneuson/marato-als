import { fill, useT } from "../i18n";
import type { Visit } from "../types";
import BodyMap from "./BodyMap";
import HeadReplay from "./HeadReplay";
import "./three.css";

// Lazy-loaded by the patient view so three.js stays out of the first page load.
export default function ThreeCard({ shown, start }: { shown: Visit[]; start: number }) {
  const t = useT();
  return (
    <section className="card three-card">
      <div>
        <h2>{fill(t("bodyMapAt"), { n: shown.length })}</h2>
        <BodyMap shown={shown} />
      </div>
      <div>
        <h2>{t("neckReplay")}</h2>
        <HeadReplay shown={shown} start={start} />
      </div>
    </section>
  );
}
