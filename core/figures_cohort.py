"""Cohort figures for the paper's data section (all numbers computed here, from the processed visits).

flow_<data>.png        patients → event-free at first visit → train / held-out split, usable per outcome
km_events_<data>.png   Kaplan-Meier from the first visit to each proxy, bulbar vs spinal onset, numbers at risk
                       (patients event-free for both proxies at their first visit, as in T6)

Run:  python -m core.figures_cohort [--data proact]
"""
from __future__ import annotations

import argparse
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from lifelines import KaplanMeierFitter
from lifelines.plotting import add_at_risk_counts

from core.forecast import ROOT, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS, derive_events, km_median

LABEL = {"nutrition": "Nutrition proxy", "niv": "NIV proxy"}
ONSET_COLORS = {"spinal": "#2a78d6", "bulbar": "#eb6834"}


def cohort_counts(visits: pd.DataFrame) -> dict:
    ev = derive_events(visits)
    lm = build_landmarks(visits)
    train, test = split_patients(lm)
    nut_first, niv_first = ev.nutrition_at_first, ev.niv_at_first
    c = {
        "patients": len(ev),
        "met_at_first_any": int((nut_first | niv_first).sum()),
        "met_at_first_nutrition": int(nut_first.sum()),
        "met_at_first_niv": int(niv_first.sum()),
        "event_free_both": int((~nut_first & ~niv_first).sum()),
        "train_patients": int(train.patient_id.nunique()),
        "test_patients": int(test.patient_id.nunique()),
    }
    for e in EVENTS:
        for name, part in (("train", train), ("test", test)):
            usable = part[part[f"{e}_at_risk"] & (part[f"{e}_time"] > 0)]
            c[f"{name}_{e}_patients"] = int(usable.patient_id.nunique())
            c[f"{name}_{e}_rows"] = int(len(usable))
    return c


def km_data(visits: pd.DataFrame) -> pd.DataFrame:
    ev = derive_events(visits)
    free = ev[~ev.nutrition_at_first & ~ev.niv_at_first].copy()
    onset = visits.groupby("patient_id").onset.first()
    free["onset"] = onset.reindex(free.index)
    for e in EVENTS:
        free[f"{e}_t"] = free[f"{e}_day"] - free.first_day
    return free


def flow_figure(c: dict, path, label: str) -> None:
    fig, ax = plt.subplots(figsize=(7.2, 5.2))
    ax.set_axis_off()
    ax.set(xlim=(0, 10), ylim=(0, 10))

    def box(x, y, text, w=4.6, h=1.15, fc="#f3f6fb"):
        ax.add_patch(plt.Rectangle((x - w / 2, y - h / 2), w, h, fc=fc, ec="#555", lw=0.8))
        ax.text(x, y, text, ha="center", va="center", fontsize=8.5)

    def arrow(x0, y0, x1, y1):
        ax.annotate("", (x1, y1), (x0, y0), arrowprops=dict(arrowstyle="->", color="#555", lw=0.8))

    box(3.2, 9.2, f"PRO-ACT patients with visits\nn = {c['patients']:,}")
    box(8.0, 7.6, f"Already met a proxy at first visit\nn = {c['met_at_first_any']:,}\n"
                  f"(nutrition {c['met_at_first_nutrition']:,}, NIV {c['met_at_first_niv']:,})", w=3.6, h=1.35, fc="#fbf3ee")
    box(3.2, 6.0, f"Event-free for both proxies at first visit\nn = {c['event_free_both']:,}\n"
                  "(cohort description, Kaplan-Meier)", h=1.35)
    arrow(3.2, 8.6, 3.2, 6.7)
    arrow(3.2, 7.6, 6.2, 7.6)
    box(1.95, 3.4, f"Training patients (80%)\nn = {c['train_patients']:,}\n"
                   f"usable: nutrition {c['train_nutrition_patients']:,},\nNIV {c['train_niv_patients']:,}",
        w=3.5, h=1.6)
    box(7.05, 3.4, f"Held-out patients (20%)\nn = {c['test_patients']:,}\n"
                   f"usable: nutrition {c['test_nutrition_patients']:,},\nNIV {c['test_niv_patients']:,}",
        w=3.5, h=1.6)
    ax.text(5, 5.0, "All patients split 80/20 (seed 2026); a patient contributes every visit at which it is\n"
                    "still free of that proxy (landmarks), so prevalent patients can enter for the other outcome",
            ha="center", va="center", fontsize=7.5, color="#444")
    arrow(4.0, 4.6, 2.6, 4.25)
    arrow(6.0, 4.6, 7.4, 4.25)
    ax.text(5, 1.6, f"Landmark rows, held-out: nutrition {c['test_nutrition_rows']:,}, NIV {c['test_niv_rows']:,}",
            ha="center", fontsize=8)
    ax.set_title(f"Patient flow, {label}", fontsize=10)
    fig.tight_layout()
    fig.savefig(path, dpi=160)
    plt.close(fig)


def km_figure(free: pd.DataFrame, path, label: str) -> dict:
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.6), sharey=True)
    medians = {}
    for ax, e in zip(axes, EVENTS):
        fitters = []
        for onset in ("spinal", "bulbar"):
            g = free[(free.onset == onset) & free[f"{e}_t"].notna()]
            km = KaplanMeierFitter(label=f"{onset} (n={len(g):,})").fit(g[f"{e}_t"], g[f"{e}_observed"])
            km.plot_survival_function(ax=ax, ci_show=True, color=ONSET_COLORS[onset])
            fitters.append(km)
            medians[f"{e}_{onset}"] = km_median(g[f"{e}_t"], g[f"{e}_observed"])
        ax.set(title=LABEL[e], xlabel="Days from first visit", xlim=(0, 730))
        ax.set_xticks([0, 180, 365, 545, 730])
        add_at_risk_counts(*fitters, ax=ax, rows_to_show=["At risk"])
    axes[0].set_ylabel("Proportion free of the proxy")
    fig.suptitle(f"Time to each proxy outcome by onset site, {label}", fontsize=10)
    fig.tight_layout()
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return medians


def main(argv=None):
    ap = argparse.ArgumentParser(description="Cohort figures")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    a = ap.parse_args(argv)
    label = "real PRO-ACT" if a.data == "proact" else "SYNTHETIC data"
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{a.data}_visits.parquet")
    out = ROOT / "paper" / "figures"
    out.mkdir(parents=True, exist_ok=True)
    counts = cohort_counts(visits)
    flow_figure(counts, out / f"flow_{a.data}.png", label)
    free = km_data(visits)
    medians = km_figure(free, out / f"km_events_{a.data}.png", label)
    for e in EVENTS:
        medians[f"{e}_all"] = km_median(free[f"{e}_t"].dropna(), free[f"{e}_observed"][free[f"{e}_t"].notna()])
    print(json.dumps({"counts": counts, "km_median_days": medians}, indent=1))


if __name__ == "__main__":
    main()
