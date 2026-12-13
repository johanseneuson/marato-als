"""Which comes first, breathing support (NIV) or the nutrition threshold? Validation of p_resp_first.

On held-out patients (same patient-level split as core.forecast), at landmark visits where the person is event-free for both
outcomes, we compare the model's p_resp_first with the order actually observed afterwards.

The order is only *known* when the first observed event happens before the other outcome is censored:
  NIV first        : NIV observed at t_r and (nutrition observed later than t_r, or nutrition censored after t_r)
  nutrition first  : the mirror case
  same visit       : both observed at the same time (reported, excluded from AUC/calibration)
  unknown          : the first observed event comes after the other outcome was censored, or no event at all
(The pooled metric in core.forecast treats censored times as infinite, which mislabels some "unknown" cases; this module does not.)

Outputs: AUC (Mann-Whitney) with a patient bootstrap 95% CI, calibration by decile (figure), % NIV first, all overall
and by onset site. Run:  python -m core.eval_order [--data proact|synth]
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import pandas as pd

from core.forecast import ROOT, Forecaster, features, split_patients
from core.landmark import build_landmarks


def known_order(lm: pd.DataFrame) -> pd.Series:
    """Per landmark row: 'niv', 'nutrition', 'same', 'unknown', or NaN when not event-free for both."""
    tn, tr = lm.nutrition_time.astype(float), lm.niv_time.astype(float)
    en, er = lm.nutrition_event.astype(bool), lm.niv_event.astype(bool)
    out = pd.Series("unknown", index=lm.index, dtype=object)
    out[er & ((en & (tr < tn)) | (~en & (tr < tn)))] = "niv"
    out[en & ((er & (tn < tr)) | (~er & (tn < tr)))] = "nutrition"
    out[en & er & (tn == tr)] = "same"
    both = lm.nutrition_at_risk.astype(bool) & lm.niv_at_risk.astype(bool) & (tn > 0) & (tr > 0)
    return out.where(both)


def auc(p: np.ndarray, y: np.ndarray) -> float:
    """P(score of a random positive > a random negative), ties count half."""
    pos, neg = np.sort(p[y]), np.sort(p[~y])
    if len(pos) == 0 or len(neg) == 0:
        return float("nan")
    ranks = (np.searchsorted(neg, pos, "left") + np.searchsorted(neg, pos, "right")) / 2
    return float(ranks.mean() / len(neg))


def bootstrap_auc(p, y, groups, n=200, seed=0):
    rng = np.random.default_rng(seed)
    ids = np.unique(groups)
    idx_by = {g: np.flatnonzero(groups == g) for g in ids}
    vals = []
    for _ in range(n):
        pick = np.concatenate([idx_by[g] for g in rng.choice(ids, len(ids), replace=True)])
        vals.append(auc(p[pick], y[pick]))
    lo, hi = np.nanpercentile(vals, [2.5, 97.5])
    return float(lo), float(hi)


def calibration(p: np.ndarray, y: np.ndarray, bins: int = 10) -> list[tuple[float, float, int]]:
    q = pd.qcut(p, bins, labels=False, duplicates="drop")
    return [(float(p[q == b].mean()), float(y[q == b].mean()), int((q == b).sum())) for b in np.unique(q)]


def summarize(rows: pd.DataFrame, p: np.ndarray, label: str, boot: int = 200) -> dict:
    order = rows["order"].to_numpy()
    counts = pd.Series(order).value_counts().to_dict()
    known = np.isin(order, ["niv", "nutrition"])
    y = order[known] == "niv"
    pk, g = p[known], rows.patient_id.to_numpy()[known]
    lo, hi = bootstrap_auc(pk, y, g, boot) if known.sum() > 20 else (float("nan"), float("nan"))
    return {
        "subset": label,
        "rows": int(len(rows)), "patients": int(rows.patient_id.nunique()),
        "known_order_rows": int(known.sum()), "known_order_patients": int(pd.Series(g).nunique()),
        "pct_niv_first": round(100 * float(y.mean()), 1) if known.any() else None,
        "pct_same_visit": round(100 * counts.get("same", 0) / len(rows), 1),
        "pct_unknown": round(100 * counts.get("unknown", 0) / len(rows), 1),
        "mean_predicted_niv_first": round(100 * float(pk.mean()), 1) if known.any() else None,
        "auc": round(auc(pk, y), 3), "auc_ci95": [round(lo, 3), round(hi, 3)],
        "calibration": calibration(pk, y) if known.sum() >= 50 else [],
    }


def plot(results: list[dict], path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(5.2, 4.6))
    styles = {"all visits": ("#222222", "o"), "bulbar onset": ("#2a78d6", "s"), "spinal onset": ("#eb6834", "^")}
    for r in results:
        if r["subset"] not in styles or not r["calibration"]:
            continue
        c, m = styles[r["subset"]]
        xs, ys, _ = zip(*r["calibration"])
        ax.plot(xs, ys, marker=m, color=c, label=f"{r['subset']} (AUC {r['auc']:.2f}, n={r['known_order_patients']})")
    ax.plot([0, 1], [0, 1], "--", color="0.6", linewidth=1)
    ax.set(xlim=(0, 1), ylim=(0, 1), xlabel="predicted P(NIV criteria first)", ylabel="observed share with NIV first",
           title=f"Which comes first: calibration\n{label}, held-out patients, known-order visits")
    ax.legend(frameon=False, fontsize=8, loc="upper left")
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)


def run(data: str = "proact", boot: int = 200) -> list[dict]:
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{data}_visits.parquet"))
    train, test = split_patients(lm)
    model = Forecaster().fit(train, data)
    test = test.assign(order=known_order(test))
    rows = test[test.order.notna()].reset_index(drop=True)
    p = model.p_resp_first(features(rows))
    first = (rows.visit_number == rows.groupby("patient_id").visit_number.transform("min")).to_numpy()
    subsets = [("all visits", np.ones(len(rows), bool)), ("first visit", first),
               ("bulbar onset", (rows.onset == "bulbar").to_numpy()), ("spinal onset", (rows.onset == "spinal").to_numpy())]
    results = [summarize(rows[m].reset_index(drop=True), p[m], name, boot) for name, m in subsets]
    label = "real PRO-ACT" if data == "proact" else "SYNTHETIC data"
    plot(results, ROOT / "data" / "figures" / f"order_calibration_{data}.png", label)
    return results


def main(argv=None):
    ap = argparse.ArgumentParser(description="Validate p_resp_first")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    ap.add_argument("--boot", type=int, default=200)
    a = ap.parse_args(argv)
    res = run(a.data, a.boot)
    print("| subset | patients (known order) | % NIV first | mean predicted % | AUC (95% CI) | same visit % | unknown % |")
    print("|---|---|---|---|---|---|---|")
    for r in res:
        print(f"| {r['subset']} | {r['patients']:,} ({r['known_order_patients']:,}) | {r['pct_niv_first']} | "
              f"{r['mean_predicted_niv_first']} | {r['auc']:.2f} ({r['auc_ci95'][0]:.2f}–{r['auc_ci95'][1]:.2f}) | "
              f"{r['pct_same_visit']} | {r['pct_unknown']} |")
    print(json.dumps([{k: v for k, v in r.items() if k != "calibration"} for r in res]))


if __name__ == "__main__":
    main()
