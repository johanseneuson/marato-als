const CRITERIA = [
  {
    n: "01",
    t: "Both risks together",
    d: "Forecasts nutritional decline (gastrostomy window) and respiratory decline (NIV criteria) side by side, not in isolation.",
  },
  {
    n: "02",
    t: "Which comes first",
    d: "Estimates the probability that breathing meets NIV criteria before swallowing/weight crosses the gastrostomy threshold (AUC 0.80, T71).",
  },
  {
    n: "03",
    t: "Refreshed every visit",
    d: "Uses whatever routine measurements are recorded today (ALSFRS-R, weight, FVC) and shows what moved the forecast since the last visit.",
  },
  {
    n: "04",
    t: "Every number traced",
    d: "No hidden scores. Every figure on screen points to its API field, results file (T5–T169), or literature citation, and labels synthetic data.",
  },
];

export default function QuestionSection() {
  return (
    <section id="question" className="how-sec">
      <div className="how-sec-k">02 · The clinical question</div>
      <h2>Which need comes first, and when is the safe window?</h2>
      <p className="how-prose">
        In amyotrophic lateral sclerosis (ALS), dysphagia drives weight loss, malnutrition, and aspiration risk, while
        diaphragm weakness leads to respiratory failure. European guidelines recommend considering gastrostomy (PEG/RIG)
        before respiratory function falls too far, because placing a tube once forced vital capacity (FVC) drops below
        50% predicted carries higher procedural risk{" "}
        <cite className="how-cite" title="EAN 2024 guideline on ALS management (memory/LITERATURE.md)">
          [EAN 2024]
        </cite>
        .
      </p>
      <p className="how-prose">
        Placing a tube too early exposes a patient to an unnecessary procedure; placing it too late risks malnutrition
        and unsafe sedation. Routine clinics collect ALSFRS-R, weight, and FVC at every visit, yet we found no tool that
        turns those visits into a joint, updated timeline for both needs.
      </p>

      <div className="how-two">
        <div className="how-col">
          <h3>Published single-visit tools</h3>
          <ul>
            <li>Predict one outcome (usually gastrostomy within 6 months) from a single baseline visit (e.g. Lizio et al., 2026; 263 patients).</li>
            <li>Do not estimate whether respiratory decline will arrive before the nutritional threshold.</li>
            <li>Do not show an uncertainty band or an act-before date that updates at follow-up.</li>
          </ul>
        </div>
        <div className="how-col how-col-us">
          <h3>ALS Compass</h3>
          <ul>
            <li>Models both nutritional and NIV proxy timelines from 9,751 PRO-ACT trial patients (84,890 visits, T5).</li>
            <li>Reports median time, 80% range, probability that breathing comes first, and a 25%-risk act-before date.</li>
            <li>Refreshes at every visit and pairs the clinician view with a jargon-free note for families.</li>
          </ul>
        </div>
      </div>

      <div className="how-criteria">
        {CRITERIA.map((c) => (
          <div key={c.n} className="how-crit">
            <span className="how-mono how-crit-n">{c.n}</span>
            <div className="how-crit-t">{c.t}</div>
            <p className="how-crit-d">{c.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
