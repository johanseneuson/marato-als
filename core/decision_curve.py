"""Decision curve: is acting at a 25% predicted risk (the app's "act before" threshold) a sensible choice?

Net benefit of "act when the predicted risk by the horizon is at least p_t" (Vickers & Elkin 2006), for censored
outcomes (Vickers et al. 2008): among landmark rows flagged at p_t, the event share by the horizon comes from a
Kaplan-Meier estimate, so censored rows count without pretending to know their outcome.

    NB(p_t) = TP/n - FP/n * p_t / (1 - p_t)
    TP/n = P(flagged) * (1 - S_flagged(tau)),  FP/n = P(flagged) * S_flagged(tau)

Compared with "act for everyone" (all rows flagged) and "act for no one" (NB = 0), at 180 and 365 days for both
outcomes. Same split and model as core.forecast: patient-level 80/20, seed 2026, refitted on the training patients, scored on
every landmark visit of the held-out patients (a decision is made at each visit). The 95% CI of the net benefit at
25% comes from a patient-level bootstrap.

Run:  python -m core.decision_curve [--data proact|synth] [--boot 200]
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import pandas as pd
from lifelines import KaplanMeierFitter

from core.forecast import ACT_RISK, HORIZONS, ROOT, Forecaster, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS

THRESHOLDS = np.round(np.arange(0.05, 0.501, 0.01), 2)
LABEL = {"nutrition": "Nutrition threshold", "niv": "NIV criteria"}


def event_share(time: np.ndarray, event: np.ndarray, tau: float) -> float:
    """Kaplan-Meier estimate of P(event by tau)."""
    if len(time) == 0:
        return 0.0
    km = KaplanMeierFitter().fit(time, event)
    return float(1 - km.survival_function_at_times([tau]).iloc[0])


def net_benefit(time: np.ndarray, event: np.ndarray, risk: np.ndarray, tau: float, thresholds=THRESHOLDS) -> dict:
    """Net benefit of the model, of acting for everyone and of acting for no one, per threshold probability."""
    n = len(time)
    everyone_events = event_share(time, event, tau)
    model, everyone, flagged = [], [], []
    for pt in thresholds:
        odds = pt / (1 - pt)
        pos = risk >= pt
        share = pos.mean()
        p = event_share(time[pos], event[pos], tau) if pos.any() else 0.0
        model.append(share * p - share * (1 - p) * odds)
        everyone.append(everyone_events - (1 - everyone_events) * odds)
        flagged.append(float(share))
    return {"thresholds": [float(t) for t in thresholds], "model": model, "everyone": everyone, "none": [0.0] * len(thresholds),
            "flagged_share": flagged, "event_share": everyone_events, "rows": int(n)}


def useful_range(curve: dict) -> list[list[float]]:
    """Threshold intervals where the model beats both acting for everyone and acting for no one."""
    out, start = [], None
    for t, m, a in zip(curve["thresholds"], curve["model"], curve["everyone"]):
        good = m > 0 and m > a
        if good and start is None:
            start = t
        if not good and start is not None:
            out.append([start, prev])
            start = None
        prev = t
    if start is not None:
        out.append([start, curve["thresholds"][-1]])
    return out


def bootstrap_at(patients: np.ndarray, time, event, risk, tau: float, pt: float, boot: int, seed: int = 0) -> dict:
    """Patient-level bootstrap of model NB minus the best default (everyone or no one) at one threshold."""
    rng = np.random.default_rng(seed)
    ids = np.unique(patients)
    pos = {g: np.flatnonzero(patients == g) for g in ids}
    nb, gain = [], []
    for _ in range(boot):
        idx = np.concatenate([pos[g] for g in rng.choice(ids, len(ids), replace=True)])
        c = net_benefit(time[idx], event[idx], risk[idx], tau, np.array([pt]))
        nb.append(c["model"][0])
        gain.append(c["model"][0] - max(c["everyone"][0], 0.0))
    ci = lambda v: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]
    return {"nb_ci95": ci(nb), "gain_ci95": ci(gain)}


def run(data: str = "proact", boot: int = 200) -> list[dict]:
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{data}_visits.parquet")
    lm = build_landmarks(visits)
    train, test = split_patients(lm)
    model = Forecaster().fit(train, data)
    x = features(test)
    results = []
    for ev in EVENTS:
        at = (test[f"{ev}_at_risk"] & (test[f"{ev}_time"] > 0)).to_numpy()
        rows = test[at].reset_index(drop=True)
        t = rows[f"{ev}_time"].to_numpy(float)
        e = rows[f"{ev}_event"].to_numpy(bool)
        for tau in HORIZONS:
            risk = 1 - model.survival(x[at], ev, np.array([tau], float))[:, 0]
            curve = net_benefit(t, e, risk, tau)
            k = curve["thresholds"].index(ACT_RISK)
            res = {"outcome": ev, "horizon_days": tau, "patients": int(rows.patient_id.nunique()), **curve,
                   "useful_range": useful_range(curve),
                   "at_act_risk": {"threshold": ACT_RISK, "model": curve["model"][k], "everyone": curve["everyone"][k],
                                   "flagged_share": curve["flagged_share"][k],
                                   **bootstrap_at(rows.patient_id.to_numpy(), t, e, risk, tau, ACT_RISK, boot)}}
            results.append(res)
    return results


def plot(results: list[dict], path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(len(EVENTS), len(HORIZONS), figsize=(9, 6.4), sharex=True)
    color = {"nutrition": "#2a78d6", "niv": "#eb6834"}
    for i, ev in enumerate(EVENTS):
        for j, tau in enumerate(HORIZONS):
            ax = axes[i][j]
            r = next(r for r in results if r["outcome"] == ev and r["horizon_days"] == tau)
            pts = np.array(r["thresholds"]) * 100
            ax.plot(pts, r["model"], color=color[ev], linewidth=2, label="Act if model risk ≥ threshold")
            ax.plot(pts, r["everyone"], color="0.45", linewidth=1.2, linestyle="--", label="Act for everyone")
            ax.axhline(0, color="0.2", linewidth=1, label="Act for no one")
            ax.axvline(ACT_RISK * 100, color="0.6", linestyle=":", linewidth=1)
            top = max(max(r["model"]), r["event_share"], 0.02)
            ax.set_ylim(-0.25 * top, 1.1 * top)
            ax.set_title(f"{LABEL[ev]}, {tau} days", fontsize=10)
            if i == len(EVENTS) - 1:
                ax.set_xlabel("Threshold probability (%)")
            if j == 0:
                ax.set_ylabel("Net benefit")
            ax.text(ACT_RISK * 100 + 0.7, 1.02 * top, "25% (app)", fontsize=8, color="0.4", va="top")
    axes[0][0].legend(frameon=False, fontsize=8, loc="lower left")
    fig.suptitle(f"Decision curves, {label}, held-out patients (every landmark visit)", fontsize=11)
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)


def table(results: list[dict]) -> str:
    lines = ["| outcome | horizon | rows (patients) | event share | flagged at 25% | NB model at 25% (95% CI) | NB act for everyone | "
             "gain over best default (95% CI) | model beats both defaults at |",
             "|---|---|---|---|---|---|---|---|---|"]
    for r in results:
        a = r["at_act_risk"]
        rng = ", ".join(f"{lo:.0%}–{hi:.0%}" for lo, hi in r["useful_range"]) or "none"
        lines.append(f"| {r['outcome']} | {r['horizon_days']} d | {r['rows']:,} ({r['patients']:,}) | {r['event_share']:.2f} | "
                     f"{a['flagged_share']:.2f} | {a['model']:.3f} ({a['nb_ci95'][0]:.3f}–{a['nb_ci95'][1]:.3f}) | "
                     f"{a['everyone']:.3f} | {a['model'] - max(a['everyone'], 0):.3f} "
                     f"({a['gain_ci95'][0]:.3f}–{a['gain_ci95'][1]:.3f}) | {rng} |")
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Decision curves for the act-before threshold")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    ap.add_argument("--boot", type=int, default=200)
    a = ap.parse_args(argv)
    res = run(a.data, a.boot)
    label = "real PRO-ACT" if a.data == "proact" else "SYNTHETIC data"
    path = ROOT / "data" / "figures" / f"decision_curve_{a.data}.png"
    plot(res, path, label)
    print(table(res))
    print(f"figure: {path.relative_to(ROOT)}")
    print(json.dumps([{k: v for k, v in r.items() if k not in ("model", "everyone", "none", "flagged_share", "thresholds")}
                      for r in res]))


if __name__ == "__main__":
    main()
