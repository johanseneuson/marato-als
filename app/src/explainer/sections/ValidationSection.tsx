import { useEffect, useState } from "react";

interface ApiModelSummary {
  data?: string;
  synthetic?: boolean;
  n_patients_test?: number;
  nutrition?: { c_index?: number; auc_180?: number; auc_365?: number };
  niv?: { c_index?: number; auc_180?: number; auc_365?: number };
}

const VALIDATION_ROWS = [
  {
    check: "Current visit vs full history (fixed landmark 0/6/12 mo)",
    result: "C-index gap −0.01 to 0.00 (tie)",
    takeaway: "Most ranking accuracy comes from where the patient is today; we do not claim trajectory slopes add accuracy.",
    src: "T166",
  },
  {
    check: "Refreshing every visit vs once-only baseline Cox (follow-up)",
    result: "0.81 vs 0.71 (tube) · 0.78 vs 0.70 (NIV)",
    takeaway: "Equal at visit 1 (0.76 / 0.73); re-forecasting at follow-up stays calibrated as scores change.",
    src: "T8",
  },
  {
    check: "Model vs straight-line extrapolation of patient decline",
    result: "0.80 vs 0.72 (tube) · 0.77 vs 0.69 (NIV)",
    takeaway: "+0.08 C-index (95% CI 0.07–0.10) for both outcomes, plus calibrated probabilities.",
    src: "T140",
  },
  {
    check: "Lizio-style 6-month refit on PRO-ACT vs ours",
    result: "AUC 0.80 vs 0.82 (visit 1) · 0.80 vs 0.86 (6 mo)",
    takeaway: "Refitted Lizio specification (age, bulbar, FVC) on the same proxy task; their published 0.91 is on clinic PEG dates.",
    src: "T167",
  },
  {
    check: "Which comes first (breathing before nutrition)",
    result: "AUC 0.80 (95% CI 0.77–0.83)",
    takeaway: "52.0% predicted vs 54.2% observed (T71). Competing-risks with death keeps AUC 0.80 and cuts calibration error 0.087 → 0.055 (T168).",
    src: "T71 · T168",
  },
  {
    check: "Warning lead time & 25% act-before decision curve",
    result: "Median 120 d warning (IQR 70–188)",
    takeaway: "At 365 d, model beats act-for-all and act-for-none across 8–50% (tube) and 7–50% (NIV); gain ~0.05 at 25%.",
    src: "T113 · T79",
  },
  {
    check: "Subgroups & proxy sensitivity (7 definitions)",
    result: "C-index +0.06 to +0.16 across all 7",
    takeaway: "Improves with visits (0.76→0.82 tube, 0.73→0.79 NIV). Weak spots: bulbar nutrition (0.69) and missing FVC for NIV (0.70).",
    src: "T72 · T77",
  },
];

export default function ValidationSection() {
  const [liveModel, setLiveModel] = useState<ApiModelSummary | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/model")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d && setLiveModel(d))
      .catch(() => undefined);
    return () => void (live = false);
  }, []);

  return (
    <section id="validation" className="how-sec">
      <div className="how-sec-k">07 · Does it work?</div>
      <h2>Held-out PRO-ACT validation, with the caveats intact</h2>
      <p className="how-prose">
        Every number below comes from held-out PRO-ACT patients never seen during training (1,950 patients). The honest
        headline: <strong>most accuracy comes from where the patient is today</strong> (T166). What ALS Compass adds is
        both risks together, their order, and a guideline-anchored window refreshed at every visit.
      </p>

      {liveModel && (
        <div className="how-api-note">
          <span className="how-mono">
            Live /api/model: {liveModel.data ?? "loaded"}
            {liveModel.synthetic ? " (synthetic)" : " (real PRO-ACT)"}
            {liveModel.nutrition?.c_index != null && ` · nutrition C ${liveModel.nutrition.c_index.toFixed(2)}`}
            {liveModel.niv?.c_index != null && ` · NIV C ${liveModel.niv.c_index.toFixed(2)}`}
          </span>
        </div>
      )}

      <table className="how-table">
        <thead>
          <tr>
            <th>Evaluation</th>
            <th>Held-out PRO-ACT</th>
            <th>What it means</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {VALIDATION_ROWS.map((row) => (
            <tr key={row.check}>
              <td>{row.check}</td>
              <td className="how-mono">{row.result}</td>
              <td>{row.takeaway}</td>
              <td className="how-mono muted">{row.src}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
