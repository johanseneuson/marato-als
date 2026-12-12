"""Published-style baselines: predict once, at the first visit, and never update.

1. dFS rule: progression rate at the first visit, dFS = (48 - ALSFRS-R total) / months since onset, cut at 0.5 and
   1.0 points/month into slow / intermediate / fast [cutoffs unconfirmed]; Kaplan-Meier curve per group.
2. First-visit Cox: proportional hazards on first-visit features only (age, sex, onset site, diagnostic delay, dFS,
   ALSFRS-R total and bulbar / respiratory subscores, FVC), like single-time-point prognostic models.

Both are fitted on the first visit of training patients, with time counted from that visit. At a later visit the
first-visit forecast is carried forward, conditioned on being event-free so far: S(elapsed + t) / S(elapsed).
They are scored with the dynamic model (core.forecast) on the same split, rows and metrics (core.metrics).

Run: python -m core.baseline --data synth|proact
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from core.landmark import MONTH, build_landmarks
from core.metrics import HORIZONS, KaplanMeier, evaluate_survival, split_patients
from core.outcomes import EVENTS

ROOT = Path(__file__).resolve().parent.parent
DFS_CUTS = (0.5, 1.0)  # points/month: slow < 0.5 <= intermediate <= 1.0 < fast [unconfirmed]
DFS_GROUPS = ("slow", "intermediate", "fast")


def delta_fs(lm: pd.DataFrame) -> pd.Series:
    months = (lm.days_since_onset.astype(float) / MONTH).clip(lower=1)
    return ((48 - lm.alsfrs_total.astype(float)) / months).clip(lower=0)


def dfs_group(lm: pd.DataFrame) -> pd.Series:
    """Missing dFS goes to the intermediate group."""
    rate = delta_fs(lm)
    group = np.where(rate < DFS_CUTS[0], 0, np.where(rate <= DFS_CUTS[1], 1, 2))
    return pd.Series(np.where(rate.isna(), 1, group), index=lm.index)


def static_features(lm: pd.DataFrame) -> pd.DataFrame:
    x = pd.DataFrame(index=lm.index)
    x["age"] = lm.age.astype(float)
    x["male"] = (lm.sex == "M").astype(float)
    x["bulbar_onset"] = (lm.onset == "bulbar").astype(float)
    x["log_days_since_onset"] = np.log(lm.days_since_onset.astype(float).clip(lower=30))
    x["delta_fs"] = delta_fs(lm).clip(upper=5)
    x["alsfrs_total"] = lm.alsfrs_total.astype(float)
    x["bulbar_score"] = lm.bulbar.astype(float)
    x["respiratory_score"] = lm.respiratory.astype(float)
    x["fvc_pct_pred"] = lm.fvc_pct_pred.astype(float)
    x["fvc_missing"] = lm.fvc_pct_pred.isna().astype(float)
    return x


def fit_cox(x: np.ndarray, time: np.ndarray, event: np.ndarray, penalizer: float = 0.01, iters: int = 50):
    """Cox proportional hazards by Newton-Raphson, Breslow ties, L2 penalty. Returns (beta, event_times, H0)."""
    order = np.argsort(-time, kind="stable")
    x, time, event = x[order], time[order], event[order].astype(bool)
    n, p = x.shape
    # Rows sorted by decreasing time: the risk set of row i is rows 0..last index with the same time.
    last = np.searchsorted(-time, -time, side="right") - 1
    beta = np.zeros(p)
    for _ in range(iters):
        w = np.exp(x @ beta)
        s0 = np.cumsum(w)[last]
        s1 = np.cumsum(w[:, None] * x, axis=0)[last]
        s2 = np.cumsum(w[:, None, None] * x[:, :, None] * x[:, None, :], axis=0)[last]
        mean = s1[event] / s0[event, None]
        grad = (x[event] - mean).sum(axis=0) - penalizer * n * beta
        hess = (s2[event] / s0[event, None, None] - mean[:, :, None] * mean[:, None, :]).sum(axis=0)
        step = np.linalg.solve(hess + penalizer * n * np.eye(p), grad)
        beta += step
        if np.abs(step).max() < 1e-8:
            break
    s0 = np.cumsum(np.exp(x @ beta))[last]
    times = np.unique(time[event])
    jumps = np.array([(1 / s0[event & (time == u)]).sum() for u in times])
    return beta, times, np.cumsum(jumps)


def first_visits(lm: pd.DataFrame, event: str) -> pd.DataFrame:
    rows = lm[(lm.visit_number == 1) & lm[f"{event}_at_risk"] & (lm[f"{event}_time"] > 0)]
    return rows.set_index("patient_id")


class DfsRule:
    name = "dFS rule (first visit)"

    def fit(self, lm: pd.DataFrame) -> DfsRule:
        self.curves = {}
        for e in EVENTS:
            first = first_visits(lm, e)
            group = dfs_group(first)
            self.curves[e] = [KaplanMeier(first[f"{e}_time"][group == k], first[f"{e}_event"][group == k])
                              for k in range(len(DFS_GROUPS))]
        return self

    def first_visit_survival(self, first: pd.DataFrame, event: str, times: np.ndarray) -> np.ndarray:
        group = dfs_group(first).to_numpy()
        out = np.empty((len(first), len(times)))
        for k, km in enumerate(self.curves[event]):
            out[group == k] = km(times)[None, :]
        return out


class FirstVisitCox:
    name = "first-visit Cox"

    def fit(self, lm: pd.DataFrame, penalizer: float = 0.01) -> FirstVisitCox:
        self.models = {}
        for e in EVENTS:
            first = first_visits(lm, e)
            x = static_features(first)
            medians = x.median()
            x = x.fillna(medians)
            mean, std = x.mean(), x.std().replace(0, 1)
            beta, times, h0 = fit_cox(((x - mean) / std).to_numpy(), first[f"{e}_time"].to_numpy(float),
                                      first[f"{e}_event"].to_numpy(bool), penalizer)
            self.models[e] = dict(medians=medians, mean=mean, std=std, beta=pd.Series(beta, x.columns),
                                  times=times, h0=h0)
        return self

    def first_visit_survival(self, first: pd.DataFrame, event: str, times: np.ndarray) -> np.ndarray:
        m = self.models[event]
        z = (static_features(first).fillna(m["medians"]) - m["mean"]) / m["std"]
        risk = np.exp(z.to_numpy() @ m["beta"].to_numpy())
        h0 = np.concatenate([[0.0], m["h0"]])[np.searchsorted(m["times"], np.asarray(times, float), side="right")]
        return np.exp(-risk[:, None] * h0[None, :])


def carried_forward(model, lm: pd.DataFrame, rows: pd.Series, event: str):
    """survival_fn for landmark rows: the first-visit forecast, conditioned on reaching each row event-free."""
    first = lm.groupby("patient_id").head(1).set_index("patient_id").loc[lm.patient_id[rows]]
    elapsed = (lm.visit_day - lm.groupby("patient_id").visit_day.transform("first"))[rows].to_numpy(float)

    def survival(times: np.ndarray) -> np.ndarray:
        grid = np.unique(np.concatenate([elapsed, (elapsed[:, None] + times[None, :]).ravel()]))
        s = model.first_visit_survival(first, event, grid)
        idx = np.arange(len(first))[:, None]
        now = s[idx[:, 0], np.searchsorted(grid, elapsed)]
        later = s[idx, np.searchsorted(grid, elapsed[:, None] + times[None, :])]
        return later / np.maximum(now, 1e-12)[:, None]

    return survival


def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str) -> dict:
    from core.forecast import Forecaster, features  # dynamic model, ticket #7

    models = {"dfs_rule": DfsRule().fit(train), "first_visit_cox": FirstVisitCox().fit(train),
              "dynamic": Forecaster().fit(train, data)}
    x = features(test)
    subsets = {"all_visits": test.visit_number >= 1, "first_visit": test.visit_number == 1,
               "follow_up_visits": test.visit_number > 1}
    out: dict = {}
    for e in EVENTS:
        usable = test[f"{e}_at_risk"] & (test[f"{e}_time"] > 0)
        ref_rows = train[f"{e}_at_risk"] & (train[f"{e}_time"] > 0)
        reference = KaplanMeier(train[f"{e}_time"][ref_rows], train[f"{e}_event"][ref_rows])
        for subset, keep in subsets.items():
            rows = usable & keep
            t, d = test[f"{e}_time"][rows], test[f"{e}_event"][rows]
            fns = {name: carried_forward(m, test, rows, e) for name, m in models.items() if name != "dynamic"}
            fns["dynamic"] = lambda times, rows=rows: models["dynamic"].survival(x[rows], e, np.asarray(times, float))
            for name, fn in fns.items():
                m = evaluate_survival(t, d, fn, reference)
                m["patients"] = int(test.patient_id[rows].nunique())
                out.setdefault(e, {}).setdefault(subset, {})[name] = m
    out["cox_coefficients"] = {e: models["first_visit_cox"].models[e]["beta"].round(3).to_dict() for e in EVENTS}
    return out


def plot(metrics: dict, path: Path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    names = {"dfs_rule": "dFS rule", "first_visit_cox": "first-visit Cox", "dynamic": "updated every visit"}
    colors = {"dfs_rule": "#b9b9b9", "first_visit_cox": "#7a8fa6", "dynamic": "#1f5fa8"}
    fig, axes = plt.subplots(1, 2, figsize=(9, 4), sharey=True)
    for ax, e, title in zip(axes, EVENTS, ("Nutrition event", "NIV event")):
        subsets = ("first_visit", "follow_up_visits")
        for i, name in enumerate(names):
            vals = [metrics[e][s][name]["auc_365"] for s in subsets]
            ax.bar(np.arange(2) + (i - 1) * 0.27, vals, 0.27, color=colors[name], label=names[name])
        ax.set_xticks(range(2), ["first visit", "follow-up visits"])
        ax.set(title=title, ylim=(0.5, 1))
    axes[0].set_ylabel("time-dependent AUC at 365 days")
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc="lower center", ncol=3)
    fig.suptitle(f"Held-out patients, {label}")
    fig.tight_layout(rect=(0, 0.07, 1, 1))
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    args = ap.parse_args()
    import warnings

    warnings.filterwarnings("ignore", module="lifelines")  # variance warnings; no variances are reported
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    metrics = evaluate(train, test, args.data)
    label = "real PRO-ACT" if args.data == "proact" else "SYNTHETIC data"
    plot(metrics, ROOT / "paper" / "figures" / f"baseline_vs_dynamic_{args.data}.png", label)
    print(label)
    print(json.dumps(metrics, indent=1, default=float))


if __name__ == "__main__":
    main()
