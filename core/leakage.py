"""Leakage check: how much accuracy depends on the predictors that also define the events?

The events are thresholds on variables the model reads (swallowing item and weight loss for nutrition; FVC and the
breathing items for NIV). Features never use later visits and rows are only kept while the patient is event-free, so
this is not leakage from the future; dropping those predictors shows how much of the accuracy is closeness to the
threshold. The production model (core/forecast.py) is not changed.

    python -m core.leakage --data synth|proact [--boot 200]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines import WeibullAFTFitter
from lifelines.utils import concordance_index

from core.forecast import HORIZONS, Forecaster, _censoring_survival, auc, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS

ROOT = Path(__file__).resolve().parent.parent

# Predictors that carry the variables each event is defined by.
DEFINING = {
    "nutrition": ("q3_swallowing", "q3_swallowing_slope", "bulbar_score", "weight_loss_pct", "weight_kg_slope"),
    "niv": ("fvc_pct_pred", "fvc_pct_pred_slope", "fvc_missing", "respiratory_score"),
}
# The total score (48 points, so "points lost" too) contains the swallowing and breathing items.
TOTAL = ("points_lost_per_month", "alsfrs_total_slope")
VARIANTS = {
    "all": {e: () for e in EVENTS},
    "no_defining": DEFINING,
    "no_defining_no_total": {e: DEFINING[e] + TOTAL for e in EVENTS},
}
LABELS = {"all": "all predictors", "no_defining": "without event-defining items",
          "no_defining_no_total": "also without total-score features"}
METRICS = ("c_index", *(f"auc_{h}" for h in HORIZONS))


class Ablated(Forecaster):
    """Forecaster.fit with some predictors left out of each outcome's model."""

    def __init__(self, drop: dict[str, tuple[str, ...]], penalizer: float = 0.01):
        super().__init__(penalizer)
        self.drop = drop

    def fit(self, lm: pd.DataFrame, data: str) -> Ablated:
        self.data = data
        x = features(lm)
        self.medians = x.median().fillna(0)
        x = x.fillna(self.medians)
        self.mean, self.std = x.mean(), x.std().replace(0, 1)
        z = (x - self.mean) / self.std
        for e in EVENTS:
            rows = lm[f"{e}_at_risk"] & (lm[f"{e}_time"] > 0)
            train = z[rows].drop(columns=list(self.drop[e]))
            train["T"], train["E"] = lm[f"{e}_time"][rows], lm[f"{e}_event"][rows]
            self.models[e] = WeibullAFTFitter(penalizer=self.penalizer).fit(train, "T", "E")
        return self


def _metrics(t: np.ndarray, d: np.ndarray, risk: np.ndarray) -> list[float]:
    """C-index (on the risk at the last horizon) and the AUC at each horizon."""
    g = _censoring_survival(t, d)
    return [float(concordance_index(t, -risk[:, -1], d)),
            *(auc(t, d, risk[:, i], tau, g) for i, tau in enumerate(HORIZONS))]


def _score(rows: pd.DataFrame, event: str, models: dict[str, Forecaster], boot: int, seed: int) -> dict:
    """Metrics per variant with bootstrap CIs that resample patients, plus paired gaps against all predictors."""
    t, d = rows[f"{event}_time"].to_numpy(float), rows[f"{event}_event"].to_numpy(bool)
    x, times = features(rows), np.array(HORIZONS, float)
    risk = {v: 1 - m.survival(x, event, times) for v, m in models.items()}
    point = {v: _metrics(t, d, risk[v]) for v in models}

    by_patient = list(rows.reset_index(drop=True).groupby("patient_id").indices.values())
    rng = np.random.default_rng(seed)
    draws: dict[str, list] = {v: [] for v in models}
    for _ in range(boot):
        k = np.concatenate([by_patient[i] for i in rng.integers(0, len(by_patient), len(by_patient))])
        if not d[k].any():
            continue
        for v in models:
            draws[v].append(_metrics(t[k], d[k], risk[v][k]))

    def interval(values: np.ndarray) -> list[float]:
        return [float(q) for q in np.nanpercentile(values, [2.5, 97.5])]

    out: dict = {"rows": int(len(rows)), "patients": len(by_patient)}
    for v in models:
        out[v] = {}
        for i, name in enumerate(METRICS):
            m = {"value": point[v][i]}
            if boot:
                m["ci95"] = interval(np.array(draws[v])[:, i])
                if v != "all":
                    m["gap"] = point[v][i] - point["all"][i]
                    m["gap_ci95"] = interval(np.array(draws[v])[:, i] - np.array(draws["all"])[:, i])
            out[v][name] = m
    return out


def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str, boot: int = 200, seed: int = 2026) -> dict:
    models = {v: Ablated(drop).fit(train, data) for v, drop in VARIANTS.items()}
    out: dict = {"data": data, "boot": boot, "dropped": {v: {e: list(c) for e, c in d.items()} for v, d in VARIANTS.items()}}
    first = test.groupby("patient_id").head(1)
    for e in EVENTS:
        out[e] = {}
        for name, rows in (("all_visits", test), ("first_visit", first)):
            rows = rows[rows[f"{e}_at_risk"] & (rows[f"{e}_time"] > 0)]
            out[e][name] = _score(rows, e, models, boot, seed)
    return out


def table(res: dict) -> str:
    lines = ["| outcome | rows scored | predictors | C-index (95% CI) | AUC 180 d (95% CI) | AUC 365 d (95% CI) | "
             "C change (95% CI) |", "|---|---|---|---|---|---|---|"]

    def cell(m: dict) -> str:
        ci = m.get("ci95")
        return f"{m['value']:.2f}" + (f" ({ci[0]:.2f}-{ci[1]:.2f})" if ci else "")

    for e in EVENTS:
        for name, r in res[e].items():
            label = f"all visits ({r['rows']} / {r['patients']} pts)" if name == "all_visits" else f"first visit ({r['patients']} pts)"
            for v in VARIANTS:
                c = r[v]["c_index"]
                gap = f"{c['gap']:+.2f} ({c['gap_ci95'][0]:+.2f} to {c['gap_ci95'][1]:+.2f})" if "gap" in c else "-"
                lines.append(f"| {e} | {label} | {LABELS[v]} | " + " | ".join(cell(r[v][m]) for m in METRICS) + f" | {gap} |")
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args()
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    res = evaluate(train, test, args.data, args.boot)
    path = ROOT / "data" / "models" / f"leakage_{args.data}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(res, indent=2))
    print("SYNTHETIC data" if args.data == "synth" else "real PRO-ACT, held-out patients")
    print(table(res))
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
