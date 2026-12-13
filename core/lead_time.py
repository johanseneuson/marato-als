"""Lead time: how much warning does the dashboard's "act before" give, on held-out patients?

Same split and model as core.forecast (patient-level 80/20, seed 2026). Patients event-free for both proxies at their first visit.
At each visit v the app shows act_before_day (days from v until a 25% chance that either proxy has been met). It
"warns" at v if that day falls before the next visit (act_before_day <= gap to the next visit): waiting for the next
visit would be too late. For a patient whose first proxy is observed at day E:

  lead time = E - (day of the first warning visit before E); no warning before E = missed.

False warnings: share of patients never observed to reach either proxy who were warned at some visit with a known next
visit. Comparator: the first-visit Cox (core.baseline) gives one act-before date at the first visit, never updated; it
warns at the first visit where that date falls before the next visit.

Run:  python -m core.lead_time [--data proact]
"""
from __future__ import annotations

import argparse
import json

import numpy as np
import pandas as pd

from core.baseline import FirstVisitCox, first_visits
from core.forecast import ACT_RISK, GRID, ROOT, Forecaster, _quantile, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS, derive_events

MONTH = 30.44


RISKS = (0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5)


def act_days(joint_survival: np.ndarray, risk: float = ACT_RISK) -> np.ndarray:
    """act_before_day per row from P(neither proxy yet) on GRID, as Forecaster.predict does (risk = ACT_RISK)."""
    return np.array([_quantile(s, 1 - risk) for s in joint_survival])


def patient_table(visits: pd.DataFrame) -> pd.DataFrame:
    ev = derive_events(visits)
    ev = ev[~ev.nutrition_at_first & ~ev.niv_at_first].copy()
    obs = np.column_stack([np.where(ev[f"{e}_observed"], ev[f"{e}_day"], np.inf) for e in EVENTS])
    ev["event_day"] = obs.min(axis=1)
    ev["reached"] = np.isfinite(ev.event_day)
    return ev[["first_day", "event_day", "reached"]]


def warnings(rows: pd.DataFrame, pts: pd.DataFrame, act_abs: np.ndarray) -> pd.DataFrame:
    """rows: landmark rows (patient_id, visit_day, next_day); act_abs: absolute day of act-before per row.
    Returns one row per patient: warned (bool), warn_day, lead_days (event patients)."""
    r = rows.assign(act_abs=act_abs)
    r = r[r.next_day.notna()]
    r = r.join(pts, on="patient_id")
    r = r[r.visit_day < r.event_day]  # only visits before the first proxy (all visits for event-free patients)
    r["warn"] = r.act_abs <= r.next_day
    first = r[r.warn].groupby("patient_id").visit_day.min()
    out = pts.copy()
    out["warn_day"] = first.reindex(out.index)
    out["warned"] = out.warn_day.notna()
    out["lead_days"] = np.where(out.reached & out.warned, out.event_day - out.warn_day, np.nan)
    return out


def summarise(w: pd.DataFrame) -> dict:
    ev, free = w[w.reached], w[~w.reached]
    lead = ev.lead_days.dropna()
    return {"patients_with_event": int(len(ev)), "warned_before_event_pct": 100 * float(ev.warned.mean()),
            "lead_days_median": float(lead.median()), "lead_days_iqr": [float(lead.quantile(.25)), float(lead.quantile(.75))],
            "lead_months_median": float(lead.median() / MONTH),
            "patients_event_free": int(len(free)), "false_warning_pct": 100 * float(free.warned.mean())}


def run(data: str = "proact") -> tuple[dict, dict]:
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{data}_visits.parquet")
    lm = build_landmarks(visits)
    train, test = split_patients(lm)
    test_ids = set(test.patient_id)
    pts = patient_table(visits[visits.patient_id.isin(test_ids)])
    rows = test[test.patient_id.isin(pts.index)].sort_values(["patient_id", "visit_day"]).reset_index(drop=True)
    rows["next_day"] = rows.groupby("patient_id").visit_day.shift(-1)

    model = Forecaster().fit(train, data)
    x = features(rows)
    joint = model.survival(x, "nutrition", GRID) * model.survival(x, "niv", GRID)
    dyn = warnings(rows, pts, rows.visit_day.to_numpy(float) + act_days(joint))

    cox = FirstVisitCox().fit(train)
    head = rows.groupby("patient_id").head(1).set_index("patient_id")
    joint0 = cox.first_visit_survival(head, "nutrition", GRID) * cox.first_visit_survival(head, "niv", GRID)
    act0 = pd.Series(head.visit_day.to_numpy(float) + act_days(joint0), index=head.index)
    once = warnings(rows, pts, rows.patient_id.map(act0).to_numpy(float))

    res = {"updated every visit": summarise(dyn), "first-visit Cox (once)": summarise(once)}
    # Threshold sweep: the 25% rule mixes calibration with ranking, so compare both at equal false-warning rates.
    sweep = {"updated every visit": [], "first-visit Cox (once)": []}
    for risk in RISKS:
        d = summarise(warnings(rows, pts, rows.visit_day.to_numpy(float) + act_days(joint, risk)))
        a0 = pd.Series(head.visit_day.to_numpy(float) + act_days(joint0, risk), index=head.index)
        o = summarise(warnings(rows, pts, rows.patient_id.map(a0).to_numpy(float)))
        sweep["updated every visit"].append({"risk": risk, **d})
        sweep["first-visit Cox (once)"].append({"risk": risk, **o})
    res["sweep"] = sweep
    return res, {"updated every visit": dyn, "first-visit Cox (once)": once}


def figure(tables: dict, sweep: dict, path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, (ax0, ax) = plt.subplots(1, 2, figsize=(10, 4))
    for name, pts_ in sweep.items():
        c = {"updated every visit": "#2a6fbf", "first-visit Cox (once)": "#8a8780"}[name]
        fx = [p["false_warning_pct"] for p in pts_]
        wy = [p["warned_before_event_pct"] for p in pts_]
        ax0.plot(fx, wy, "-o", color=c, markersize=3.5, linewidth=1.5, label=name)
        for p in pts_:
            if p["risk"] in (0.05, 0.25):
                ax0.annotate(f"{p['risk']:.0%}", (p["false_warning_pct"], p["warned_before_event_pct"]),
                             textcoords="offset points", xytext=(4, -10), fontsize=7, color=c)
    ax0.plot([0, 100], [0, 100], ":", color="0.75", linewidth=1)
    ax0.set(xlabel="False warnings (% of event-free patients)", ylabel="Warned before the event (%)",
            xlim=(0, 100), ylim=(0, 100), title="Warning trade-off across risk thresholds")
    ax0.title.set_fontsize(10)
    ax0.legend(frameon=False, fontsize=8, loc="lower right")
    colors = {"updated every visit": "#2a6fbf", "first-visit Cox (once)": "#8a8780"}
    bins = np.arange(0, 25, 1)
    for name, w in tables.items():
        ev = w[w.reached]
        months = (ev.lead_days / MONTH).dropna()
        missed = 100 * (1 - ev.warned.mean())
        ax.hist(months.clip(upper=24), bins=bins, histtype="step", linewidth=1.8, color=colors[name],
                weights=np.full(len(months), 100 / len(ev)),
                label=f"{name}: median {months.median():.1f} months, missed {missed:.0f}%")
    ax.set(xlabel="Warning before the first proxy event (months)", ylabel="% of patients with an event",
           title="Lead time at the app's 25% threshold")
    fig.suptitle(f"Act-before warning, {label}, held-out patients", fontsize=10)
    ax.title.set_fontsize(10)
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Lead time of the act-before warning")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    a = ap.parse_args(argv)
    res, tables = run(a.data)
    label = "real PRO-ACT" if a.data == "proact" else "SYNTHETIC data"
    figure(tables, res["sweep"], ROOT / "data" / "figures" / f"lead_time_{a.data}.png", label)
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
