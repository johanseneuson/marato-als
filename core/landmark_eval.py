"""Fixed-landmark evaluation: one row per patient, so no patient counts more than once.

The headline metrics of core.forecast pool every landmark visit of the test patients (about 6.6 rows per patient on
PRO-ACT). Two rows of one patient share one event day, so the later row always has less time left and the pair is
almost free for any model that sees the current visit. Here each test patient contributes at most one row per
landmark: the last visit at or before 0, 6 and 12 months after their first visit (within WINDOW days), event-free at
that visit. Time is counted from that visit.

Compared on exactly the same rows:
  model        our dynamic Weibull forecast (core.forecast), trained on the train patients' landmark rows
  latest_cox   Cox PH refit on the same rows' current-visit values only (no slopes, no history flag)
  threshold    no fit: how close the current visit is to the event definition
                 nutrition = max(1[swallowing == 3] / 2, weight loss % / 10)
                 NIV       = max((100 - FVC%) / 50, (4 - dyspnea) / 8)   (q11/q12 are 4 in every at-risk row)
Patient bootstrap (resample patients, 200 reps) gives 95% CIs for each C-index and for the gaps model - latest_cox and
model - threshold.

    python -m core.landmark_eval --data synth|proact [--boot 200]
"""
from __future__ import annotations

import argparse
import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines import CoxPHFitter
from lifelines.utils import concordance_index

from core.forecast import HORIZONS, Forecaster, _censoring_survival, auc, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS

ROOT = Path(__file__).resolve().parent.parent
LANDMARKS = (0, 182, 365)  # days after the first visit
WINDOW = 120  # the visit used for a landmark is at most this many days before it
METHODS = ("model", "latest_cox", "threshold")


def current_features(lm: pd.DataFrame) -> pd.DataFrame:
    """The model's inputs without anything that needs an earlier visit."""
    x = features(lm)
    return x.drop(columns=[c for c in x.columns if c.endswith("_slope")] + ["has_history"])


def threshold_risk(lm: pd.DataFrame, event: str) -> np.ndarray:
    if event == "nutrition":
        swallow = (lm.q3_swallowing.astype(float) <= 3).astype(float) / 2
        weight = lm.weight_loss_pct.astype(float).fillna(0).clip(lower=0) / 10
        return np.maximum(swallow, weight).to_numpy()
    fvc = ((100 - lm.fvc_pct_pred.astype(float)) / 50).clip(lower=0).fillna(0)
    dyspnea = ((4 - lm.q10_dyspnea.astype(float)) / 8).clip(lower=0).fillna(0)
    return np.maximum(fvc, dyspnea).to_numpy()


def landmark_rows(lm: pd.DataFrame, event: str, day: int) -> pd.DataFrame:
    """At most one row per patient: the last visit in (day - WINDOW, day], at risk with time left."""
    ok = lm[f"{event}_at_risk"] & (lm[f"{event}_time"] > 0) & (lm.visit_day <= day) & (lm.visit_day > day - WINDOW)
    if day == 0:
        ok &= lm.visit_number == 1
    rows = lm[ok].sort_values(["patient_id", "visit_day"])
    return rows.groupby("patient_id").tail(1).reset_index(drop=True)


class LatestCox:
    def fit(self, train: pd.DataFrame, event: str) -> LatestCox:
        rows = train[train[f"{event}_at_risk"] & (train[f"{event}_time"] > 0)]
        x = current_features(rows)
        self.medians = x.median().fillna(0)
        x = x.fillna(self.medians)
        self.cols = [c for c in x.columns if x[c].std() > 0]
        self.mean, self.std = x[self.cols].mean(), x[self.cols].std()
        z = (x[self.cols] - self.mean) / self.std
        z["T"], z["E"] = rows[f"{event}_time"].to_numpy(), rows[f"{event}_event"].to_numpy()
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            self.cph = CoxPHFitter(penalizer=0.01).fit(z, "T", "E")
        return self

    def risk(self, lm: pd.DataFrame, times) -> np.ndarray:
        """P(event by t), shape (len(lm), len(times))."""
        x = current_features(lm).fillna(self.medians)
        z = (x[self.cols] - self.mean) / self.std
        s = self.cph.predict_survival_function(z, times=list(times)).to_numpy().T
        return 1 - s


def _c(t, d, risk) -> float:
    return float(concordance_index(t, -risk, d))


def score(rows: pd.DataFrame, event: str, risks: dict[str, np.ndarray], boot: int, seed: int) -> dict:
    """risks[method] has shape (n, len(HORIZONS)); the C-index uses the last horizon's risk. Every method is compared
    with "model" (paired patient bootstrap); core.ml_benchmark passes more methods than METHODS."""
    t, d = rows[f"{event}_time"].to_numpy(float), rows[f"{event}_event"].to_numpy(bool)
    g = _censoring_survival(t, d)
    out: dict = {"patients": int(len(rows)), "events": int(d.sum())}
    methods = list(risks)
    for m in methods:
        out[m] = {"c_index": _c(t, d, risks[m][:, -1])}
        for i, tau in enumerate(HORIZONS):
            out[m][f"auc_{tau}"] = auc(t, d, risks[m][:, i], tau, g)
    if boot and len(rows) > 10 and d.sum() > 2:
        rng, draws = np.random.default_rng(seed), {m: [] for m in methods}
        for _ in range(boot):
            k = rng.integers(0, len(rows), len(rows))
            if not d[k].any():
                continue
            for m in methods:
                draws[m].append(_c(t[k], d[k], risks[m][k, -1]))
        draws = {m: np.array(v) for m, v in draws.items()}
        for m in methods:
            out[m]["c_index_ci95"] = [float(q) for q in np.percentile(draws[m], [2.5, 97.5])]
        for other in [m for m in methods if m != "model"]:
            gap = draws["model"] - draws[other]
            out[f"gap_vs_{other}"] = {"c_index": out["model"]["c_index"] - out[other]["c_index"],
                                      "ci95": [float(q) for q in np.percentile(gap, [2.5, 97.5])]}
    return out


def pooled_c(model: Forecaster, test: pd.DataFrame, event: str) -> dict:
    """The old way, for contrast: every at-risk landmark row of the test patients."""
    rows = test[test[f"{event}_at_risk"] & (test[f"{event}_time"] > 0)]
    s = model.survival(features(rows), event, np.array([HORIZONS[-1]], float))[:, 0]
    return {"rows": int(len(rows)), "patients": int(rows.patient_id.nunique()),
            "c_index": _c(rows[f"{event}_time"].to_numpy(float), rows[f"{event}_event"].to_numpy(bool), 1 - s)}


def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str, boot: int = 200, seed: int = 2026) -> dict:
    model = Forecaster().fit(train, data)
    out: dict = {"data": data, "landmarks_days": list(LANDMARKS), "window_days": WINDOW, "boot": boot}
    for e in EVENTS:
        cox = LatestCox().fit(train, e)
        out[e] = {"pooled_rows_model": pooled_c(model, test, e)}
        for day in LANDMARKS:
            rows = landmark_rows(test, e, day)
            if len(rows) < 5:
                out[e][f"month_{round(day / 30.4)}"] = {"patients": int(len(rows)), "note": "too few patients"}
                continue
            times = np.array(HORIZONS, float)
            rule = threshold_risk(rows, e)
            risks = {"model": 1 - model.survival(features(rows), e, times),
                     "latest_cox": cox.risk(rows, times),
                     "threshold": np.repeat(rule[:, None], len(HORIZONS), axis=1)}
            out[e][f"month_{round(day / 30.4)}"] = score(rows, e, risks, boot, seed)
    return out


def table(res: dict) -> str:
    lines = ["| outcome | landmark | patients (events) | model C (95% CI) | latest-visit Cox C | threshold rule C | "
             "model - Cox (95% CI) | model - rule (95% CI) |", "|---|---|---|---|---|---|---|---|"]

    def ci(v):
        return f"{v[0]:.2f}-{v[1]:.2f}" if v else "n/a"
    for e in EVENTS:
        for key, r in res[e].items():
            if not key.startswith("month_") or "model" not in r:
                continue
            gc, gt = r.get("gap_vs_latest_cox", {}), r.get("gap_vs_threshold", {})
            lines.append(
                f"| {e} | {key.split('_')[1]} mo | {r['patients']} ({r['events']}) | {r['model']['c_index']:.2f} "
                f"({ci(r['model'].get('c_index_ci95'))}) | {r['latest_cox']['c_index']:.2f} | "
                f"{r['threshold']['c_index']:.2f} | {gc.get('c_index', float('nan')):+.2f} ({ci(gc.get('ci95'))}) | "
                f"{gt.get('c_index', float('nan')):+.2f} ({ci(gt.get('ci95'))}) |")
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args()
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    res = evaluate(train, test, args.data, args.boot)
    path = ROOT / "data" / "models" / f"landmark_eval_{args.data}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(res, indent=2))
    print(table(res))
    for e in EVENTS:
        p = res[e]["pooled_rows_model"]
        print(f"pooled rows ({e}): C {p['c_index']:.2f} over {p['rows']} rows / {p['patients']} patients")
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
