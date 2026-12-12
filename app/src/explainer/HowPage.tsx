import Anatomy from "./figures/Anatomy";
import BuiltSection from "./figures/BuiltSection";
import SensorSection from "./figures/SensorSection";
import SystemDiagram from "./figures/SystemDiagram";
import DataSection from "./sections/DataSection";
import LimitsSection from "./sections/LimitsSection";
import QuestionSection from "./sections/QuestionSection";
import UpdatingSection from "./sections/UpdatingSection";
import ValidationSection from "./sections/ValidationSection";
import "./how.css";

const SECTIONS = [
  { id: "problem", n: "01", label: "Anatomy" },
  { id: "question", n: "02", label: "Question" },
  { id: "data", n: "03", label: "Data" },
  { id: "model", n: "04", label: "Pipeline" },
  { id: "updating", n: "05", label: "Updating" },
  { id: "sensor", n: "06", label: "Sensor" },
  { id: "validation", n: "07", label: "Validation" },
  { id: "limits", n: "08", label: "Limits" },
  { id: "built", n: "09", label: "Built" },
];

interface Props {
  onBack: () => void;
}

export default function HowPage({ onBack }: Props) {
  return (
    <div className="how-root">
      <header className="how-shell">
        <div className="how-top">
          <div className="how-crumb">
            <button type="button" className="how-wordmark" onClick={onBack}>
              ALS Compass
            </button>
            <span className="how-sep">/</span>
            <span className="how-cur">How it works</span>
          </div>
          <div className="how-top-actions">
            <span className="how-mono how-proto">Research prototype · bitsxLaMarató 2026</span>
            <button type="button" className="how-btn" onClick={onBack}>
              ← Dashboard
            </button>
          </div>
        </div>
        <nav className="how-subnav" aria-label="Explainer sections">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`}>
              <span className="how-mono">{s.n}</span> {s.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="how-main">
        <header className="how-hero">
          <div className="how-sec-k">Technical explainer · ALS Compass</div>
          <h1>Feeding tube or breathing support: which comes first, and when?</h1>
          <p className="how-lede">
            ALS Compass reads routine clinic visits (ALSFRS-R, weight, and FVC) and forecasts both the gastrostomy
            window and non-invasive ventilation criteria, with 80% uncertainty bands, the probability that breathing
            comes first, and an act-before date that refreshes at every visit.
          </p>
        </header>

        <section id="problem" className="how-sec">
          <div className="how-sec-k">01 · The problem</div>
          <h2>Swallowing and breathing weaken on different clocks</h2>
          <p className="how-prose">
            Motor neuron loss in bulbar and respiratory pathways progresses at different speeds depending on onset
            type. Drag the month slider below to see how bulbar-onset and spinal-onset trajectories cross nutritional
            and respiratory thresholds at different times.
          </p>
          <Anatomy />
        </section>

        <QuestionSection />
        <DataSection />

        <section id="model" className="how-sec">
          <div className="how-sec-k">04 · The model</div>
          <h2>From a routine clinic visit to two curves and an act-before date</h2>
          <p className="how-prose">
            Each visit is mapped to routine clinical features and passed to two landmark survival models — one for the
            nutritional proxy and one for the NIV proxy — producing event-free curves, which-comes-first probability,
            and plain-language notes.
          </p>
          <SystemDiagram />
        </section>

        <UpdatingSection />

        <section id="sensor" className="how-sec">
          <div className="how-sec-k">06 · The sensor &amp; voice add-on</div>
          <h2>Between clinic visits: 60-second neck test and passive monitoring</h2>
          <p className="how-prose">
            Clinic visits happen every 2–3 months. We prototyped a 60-second head-motion test (NeckSense, webcam or
            AirPods), a browser <em>pa-ta-ka</em> syllable-rate task backed by real VOC-ALS data (102 ALS, 51 healthy,
            T98), and a simulated 60-day passive monitoring alert (T54). None of these feed the forecast model yet.
          </p>
          <SensorSection />
        </section>

        <ValidationSection />
        <LimitsSection />

        <section id="built" className="how-sec">
          <div className="how-sec-k">09 · How we built it</div>
          <h2>Five humans, parallel agents, and traced results</h2>
          <BuiltSection />
        </section>
      </main>
    </div>
  );
}
