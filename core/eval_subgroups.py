"""Where does the forecast work, and where doesn't it? Subgroup performance on held-out PRO-ACT patients.

Same split and model as core.forecast (patient-level 80/20, seed 2026, refitted on the training patients). For each outcome and
subgroup of landmark rows: Harrell C-index and IPCW cumulative/dynamic AUC at 365 days, each with a 95% CI from a
patient-level bootstrap. Censoring weights come from the whole test set (one Kaplan-Meier of censoring per outcome),
so subgroups are compared on the same footing.

Subgroups: onset site; prior visits (visit 1, 2, 3+); FVC at the visit (recorded % predicted, litres / the export's
predicted normal, model-estimated predicted normal, missing).

Run:  python -m core.eval_subgroups [--data proact] [--boot 100]
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import pandas as pd
from lifelines.utils import concordance_index

from core.forecast import ROOT, Forecaster, _censoring_survival, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS

TAU = 365


def weighted_auc(time, event, risk, w, tau=TAU) -> float:
    """IPCW cumulative/dynamic AUC with precomputed case weights w = 1/G(t)."""
    case, control = event & (time <= tau), time > tau
    if case.sum() < 5 or control.sum() < 5:
        return float("nan")
    others = np.sort(risk[control])
    below = (np.searchsorted(others, risk[case], "left") + np.searchsorted(others, risk[case], "right")) / 2
    return float((w[case] * below / len(others)).sum() / w[case].sum())


def cindex(time, event, risk) -> float:
    if event.sum() < 5:
        return float("nan")
    return float(concordance_index(time, -risk, event))


def metrics_with_ci(df: pd.DataFrame, boot: int, seed: int = 0) -> dict:
    """df columns: patient_id, time, event, risk, w."""
    t, e, r, w = (df[c].to_numpy() for c in ("time", "event", "risk", "w"))
    out = {"rows": int(len(df)), "patients": int(df.patient_id.nunique()), "events": int(e.sum()),
           "c_index": cindex(t, e, r), "auc_365": weighted_auc(t, e, r, w)}
    rng = np.random.default_rng(seed)
    groups = df.patient_id.to_numpy()
    ids = np.unique(groups)
    pos = {g: np.flatnonzero(groups == g) for g in ids}
    cs, aus = [], []
    for _ in range(boot):
        idx = np.concatenate([pos[g] for g in rng.choice(ids, len(ids), replace=True)])
        cs.append(cindex(t[idx], e[idx], r[idx]))
        aus.append(weighted_auc(t[idx], e[idx], r[idx], w[idx]))
    for name, vals in (("c_index", cs), ("auc_365", aus)):
        vals = np.array(vals, float)
        out[f"{name}_ci95"] = ([float(np.nanpercentile(vals, 2.5)), float(np.nanpercentile(vals, 97.5))]
                               if np.isfinite(vals).sum() >= 10 else [float("nan")] * 2)
    return out


def subgroup_masks(rows: pd.DataFrame) -> list[tuple[str, str, np.ndarray]]:
    vn = rows.visit_number.to_numpy()
    src = rows.fvc_source.fillna("missing").to_numpy()
    return [
        ("all", "all landmark visits", np.ones(len(rows), bool)),
        ("onset", "bulbar onset", (rows.onset == "bulbar").to_numpy()),
        ("onset", "spinal onset", (rows.onset == "spinal").to_numpy()),
        ("prior visits", "visit 1", vn == 1),
        ("prior visits", "visit 2", vn == 2),
        ("prior visits", "visit 3+", vn >= 3),
        ("FVC", "FVC recorded %", src == "recorded"),
        ("FVC", "FVC from litres / recorded normal", src == "subject_normal"),
        ("FVC", "FVC from litres / model normal", src == "model_normal"),
        ("FVC", "FVC missing", src == "missing"),
    ]


def run(data: str = "proact", boot: int = 100) -> list[dict]:
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{data}_visits.parquet")
    lm = build_landmarks(visits)
    if "fvc_source" in visits:
        src = visits.set_index(["patient_id", "visit_day"]).fvc_source
        lm["fvc_source"] = pd.MultiIndex.from_frame(lm[["patient_id", "visit_day"]]).map(src.to_dict().get)
        lm.loc[lm.fvc_pct_pred.isna(), "fvc_source"] = None
    else:
        lm["fvc_source"] = np.where(lm.fvc_pct_pred.isna(), None, "recorded")
    train, test = split_patients(lm)
    model = Forecaster().fit(train, data)
    x = features(test)
    results = []
    for ev in EVENTS:
        at = (test[f"{ev}_at_risk"] & (test[f"{ev}_time"] > 0)).to_numpy()
        rows = test[at].reset_index(drop=True)
        t = rows[f"{ev}_time"].to_numpy(float)
        e = rows[f"{ev}_event"].to_numpy(bool)
        risk = 1 - model.survival(x[at], ev, np.array([TAU], float))[:, 0]
        g = _censoring_survival(t, e)
        frame = pd.DataFrame({"patient_id": rows.patient_id, "time": t, "event": e, "risk": risk, "w": 1 / g(t)})
        for family, name, m in subgroup_masks(rows):
            if m.sum() < 30:
                continue
            res = metrics_with_ci(frame[m].reset_index(drop=True), boot)
            results.append({"outcome": ev, "family": family, "subgroup": name, **res})
    return results


def forest(results: list[dict], path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    names = list(dict.fromkeys(r["subgroup"] for r in results))
    fig, ax = plt.subplots(figsize=(7.2, 0.42 * len(names) + 1.4))
    colors = {"nutrition": "#2a78d6", "niv": "#eb6834"}
    for k, ev in enumerate(EVENTS):
        for i, n in enumerate(names):
            r = next((r for r in results if r["outcome"] == ev and r["subgroup"] == n), None)
            if not r or not np.isfinite(r["c_index"]):
                continue
            y = len(names) - 1 - i + (0.15 if k == 0 else -0.15)
            lo, hi = r["c_index_ci95"]
            ax.plot([lo, hi], [y, y], color=colors[ev], linewidth=2)
            ax.plot(r["c_index"], y, "o", color=colors[ev], label=("Nutrition" if ev == "nutrition" else "NIV") if i == 0 else None)
    ax.set_yticks(range(len(names)), [f"{n}" for n in reversed(names)], fontsize=9)
    ax.axvline(0.5, color="0.7", linestyle=":", linewidth=1)
    ax.set(xlabel="C-index (95% CI, patient bootstrap)", xlim=(0.5, 1.0), title=f"Subgroup performance, {label}, held-out patients")
    ax.legend(frameon=False, loc="lower right")
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Subgroup performance")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    ap.add_argument("--boot", type=int, default=100)
    a = ap.parse_args(argv)
    res = run(a.data, a.boot)
    label = "real PRO-ACT" if a.data == "proact" else "SYNTHETIC data"
    forest(res, ROOT / "data" / "figures" / f"subgroups_{a.data}.png", label)
    print("| outcome | subgroup | rows (patients; events) | C-index (95% CI) | AUC 365 d (95% CI) |")
    print("|---|---|---|---|---|")
    for r in res:
        print(f"| {r['outcome']} | {r['subgroup']} | {r['rows']:,} ({r['patients']:,}; {r['events']:,}) | "
              f"{r['c_index']:.2f} ({r['c_index_ci95'][0]:.2f}–{r['c_index_ci95'][1]:.2f}) | "
              f"{r['auc_365']:.2f} ({r['auc_365_ci95'][0]:.2f}–{r['auc_365_ci95'][1]:.2f}) |")
    print(json.dumps(res))


if __name__ == "__main__":
    main()
