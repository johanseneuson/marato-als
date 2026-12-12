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
      {/* CC BY 3.0 requires this credit (licence text: three.js examples/models/gltf/LeePerrySmith). Keep it in English. */}
      <p className="three-credit">
        3D head scan by Lee Perry-Smith (<a href="https://www.triplegangers.com/" target="_blank" rel="noreferrer">Infinite-Realities</a>),{" "}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>, modified. Based on a work at triplegangers.com.
      </p>
    </section>
  );
}
