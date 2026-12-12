const LIMITS = [
  {
    title: "Proxy outcomes, not real procedure dates",
    body: "PRO-ACT lacks gastrostomy and NIV start dates. Our proxy catches 94% of recorded tube visits (median 98 d earlier, T169) but is not specific (28% had a tube recorded). External validation on a clinic cohort with real dates (e.g. IDIBELL) is required.",
  },
  {
    title: "Trial patients differ from routine clinic patients",
    body: "Clinical-trial cohorts like PRO-ACT skew younger and progress more slowly than general ALS clinics (Zach et al., 2015). Absolute timelines will need local recalibration.",
  },
  {
    title: "History slopes do not beat the current visit",
    body: "In fixed-landmark evaluation at 0, 6, and 12 months, a Cox model using only today's visit ties our history-aware model (C-index gap −0.01 to 0.00, T166). Updating matters because today's state changes, not because past slopes add signal.",
  },
  {
    title: "Known weak spots",
    body: "Nutrition ranking is weaker in bulbar-onset patients (C-index 0.69 vs 0.81 spinal) and NIV ranking drops when FVC is missing (0.70, T72). Competing-risks with death improves which-first calibration (T168) and is not yet wired into the live API.",
  },
  {
    title: "Sensors and voice are exploratory prototypes",
    body: "NeckSense has not been validated in people with ALS (synthetic motion check only, T13) and does not feed the forecast model. Passive daily monitoring is simulated (T54). VOC-ALS voice findings (ρ 0.51, AUC 0.77, T98) are cross-sectional, single-centre, Italian, and not a model input.",
  },
  {
    title: "Research prototype, not a medical device",
    body: "ALS Compass is built for demonstration and research. It is not CE-marked, not validated for clinical decision-making, and the 25% act-before threshold is a configurable trade-off for clinicians, not a rule.",
  },
];

export default function LimitsSection() {
  return (
    <section id="limits" className="how-sec">
      <div className="how-sec-k">08 · Limits</div>
      <h2>What this prototype does not prove</h2>
      <ol className="how-limits">
        {LIMITS.map((l, i) => (
          <li key={l.title}>
            <span className="how-mono how-limit-n">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <strong>{l.title}.</strong> {l.body}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
