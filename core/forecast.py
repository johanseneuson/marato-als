"""Dynamic two-outcome forecast: at each visit, time to the nutrition event and to the NIV event.

One Weibull accelerated-failure-time model per outcome, fitted on landmark rows (one per patient-visit, unweighted:
weighting each patient equally overstated risk by up to 10 points on a validation split). "Which comes first" uses
cause-specific Weibull competing-risks models (nutrition, NIV, same visit, and death when PRO-ACT's death form is
present), falling back to the independence product when too few first-events exist to fit them.

    python -m core.forecast train --data synth|proact     # fit, evaluate, save data/models/forecast_<data>.pkl
"""
from __future__ import annotations

import argparse
import json
import pickle
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines import KaplanMeierFitter, WeibullAFTFitter
from lifelines.utils import concordance_index

from core import explain
from core.landmark import build_landmarks
from core.outcomes import EVENTS, FVC_LIMIT, WEIGHT_LOSS_PCT, event_flags
from core.schema import Visit
from core.synth import to_frame

ROOT = Path(__file__).resolve().parent.parent
MODEL_NAME = "landmark-weibull-v1"
MAX_DAYS = 1825  # forecasts are capped at 5 years
ACT_RISK = 0.25  # act before the chance that either event has happened reaches this [assumed]
GRID = np.arange(0, 3651, 10.0)
HORIZONS = (180, 365)


def features(lm: pd.DataFrame) -> pd.DataFrame:
    months_ill = (lm.days_since_onset.astype(float) / explain.MONTH).clip(lower=3)
    x = pd.DataFrame(index=lm.index)
    x["age"] = lm.age.astype(float)
    x["male"] = (lm.sex == "M").astype(float)
    x["bulbar_onset"] = (lm.onset == "bulbar").astype(float)
    x["log_days_since_onset"] = np.log(lm.days_since_onset.astype(float).clip(lower=30))
    x["points_lost_per_month"] = ((48 - lm.alsfrs_total) / months_ill).clip(0, 5)
    for col in ("q1_speech", "q3_swallowing", "weight_kg", "weight_loss_pct", "fvc_pct_pred"):
        x[col] = lm[col].astype(float)
    for name in ("bulbar", "fine_motor", "gross_motor", "respiratory"):
        x[f"{name}_score"] = lm[name]
    x["fvc_missing"] = lm.fvc_pct_pred.isna().astype(float)
    x["has_history"] = (lm.visit_number > 1).astype(float)
    for col, limit in (("alsfrs_total", 6), ("q3_swallowing", 1), ("weight_kg", 4), ("fvc_pct_pred", 15)):
        x[f"{col}_slope"] = lm[f"{col}_slope"].clip(-limit, limit).fillna(0)
    return x


class Forecaster:
    def __init__(self, penalizer: float = 0.01):
        self.penalizer = penalizer
        self.models: dict[str, WeibullAFTFitter] = {}
        self.cause_models: dict[str, WeibullAFTFitter] = {}

    def fit(self, lm: pd.DataFrame, data: str, deaths: pd.Series | None = None) -> Forecaster:
        from core.competing import first_events, fit_cause_models, load_deaths

        self.data = data
        x = features(lm)
        self.medians = x.median().fillna(0)
        x = x.fillna(self.medians)
        self.mean, self.std = x.mean(), x.std().replace(0, 1)
        z = (x - self.mean) / self.std
        for e in EVENTS:
            rows = lm[f"{e}_at_risk"] & (lm[f"{e}_time"] > 0)
            train = z[rows].copy()
            train["T"], train["E"] = lm[f"{e}_time"][rows], lm[f"{e}_event"][rows]
            self.models[e] = WeibullAFTFitter(penalizer=self.penalizer).fit(
                train, "T", "E")
        if deaths is None:
            deaths = load_deaths(ROOT / "data" / "raw" / "proact") if data == "proact" else pd.Series(dtype=float)
        self.cause_models = fit_cause_models(z, first_events(lm, deaths), self.penalizer)
        return self

    def _survival_of(self, m: WeibullAFTFitter, x: pd.DataFrame, times: np.ndarray) -> np.ndarray:
        z = (x.fillna(self.medians) - self.mean) / self.std
        beta = m.params_.loc["lambda_"]
        lam = np.exp(z[beta.index.drop("Intercept")].to_numpy() @ beta.drop("Intercept").to_numpy()
                     + beta["Intercept"])
        rho = np.exp(m.params_.loc["rho_"]["Intercept"])
        return np.exp(-(np.asarray(times, float)[None, :] / lam[:, None]) ** rho)

    def survival(self, x: pd.DataFrame, event: str, times: np.ndarray) -> np.ndarray:
        """P(still event-free at t), shape (len(x), len(times))."""
        return self._survival_of(self.models[event], x, times)

    def p_resp_first(self, x: pd.DataFrame) -> np.ndarray:
        """P(NIV proxy before nutrition proxy) from cause-specific models; falls back to independence if unfitted."""
        from core.competing import incidence

        causes = getattr(self, "cause_models", None) or {}
        if {"nutrition", "niv"} <= causes.keys():
            f = incidence({name: self._survival_of(m, x, GRID) for name, m in causes.items()})
        else:
            f = incidence({name: self.survival(x, name, GRID) for name in EVENTS})
        return f["niv"][:, -1] / np.maximum(f["niv"][:, -1] + f["nutrition"][:, -1], 1e-12)

    def predict(self, visits: list[dict | Visit]) -> dict:
        """CONTRACT forecast JSON for one patient's ordered visits."""
        visits = [v if isinstance(v, Visit) else Visit.from_dict(v) for v in visits]
        lm = build_landmarks(to_frame(visits))
        x = features(lm)
        row, now = lm.iloc[-1], x.iloc[[-1]]
        met = {e: bool(event_flags(lm)[e].any()) for e in EVENTS}

        out: dict = {"patient_id": str(row.patient_id), "as_of_day": int(row.visit_day)}
        curves = {}
        for e in EVENTS:
            if met[e]:
                out[e] = {"median_days": 0, "p10_days": 0, "p90_days": 0, "curve": [[0, 0.0]]}
                curves[e] = np.zeros(len(GRID))
                continue
            curves[e] = self.survival(now, e, GRID)[0]
            q = {name: _quantile(curves[e], level) for name, level in
                 (("median_days", 0.5), ("p10_days", 0.9), ("p90_days", 0.1))}
            end = int(np.clip(np.ceil(q["p90_days"] / 30) * 30, 360, 1080))
            days = np.arange(0, end + 1, 30)
            q["curve"] = [[int(d), round(float(s), 3)] for d, s in zip(days, self.survival(now, e, days)[0])]
            out[e] = q

        if met["nutrition"] or met["niv"]:
            p_resp = 1.0 if met["niv"] and not met["nutrition"] else 0.0 if not met["niv"] else 0.5
            act = 0
        else:
            p_resp = float(self.p_resp_first(now)[0])
            act = _quantile(curves["nutrition"] * curves["niv"], 1 - ACT_RISK)
        out["p_resp_first"] = round(p_resp, 2)
        out["act_before_day"] = act

        def median_first(feature_row: pd.Series) -> float:
            one = feature_row.to_frame().T.astype(float)
            joint = np.ones(len(GRID))
            for e in EVENTS:
                if not met[e]:
                    joint = joint * self.survival(one, e, GRID)[0]
            return _quantile(joint, 0.5)

        previous = len(lm) > 1 and not all(met.values())
        out["drivers"] = explain.drivers(
            now.iloc[0], x.iloc[-2] if previous else None, row, lm.iloc[-2] if previous else None, median_first)
        fvc = None if pd.isna(row.fvc_pct_pred) else float(row.fvc_pct_pred)
        out |= explain.summaries(out["nutrition"], out["niv"], out["p_resp_first"], met, fvc)
        out["model"] = MODEL_NAME
        out["synthetic_data"] = self.data == "synth" or bool(row.synthetic)
        return out

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(pickle.dumps(self))


def _quantile(survival: np.ndarray, level: float) -> int:
    """First day on GRID where survival is at or below level, capped at MAX_DAYS."""
    below = np.flatnonzero(survival <= level)
    return int(min(GRID[below[0]] if len(below) else MAX_DAYS, MAX_DAYS))


def load_model(data: str | None = None) -> Forecaster:
    """Load a saved model; without `data`, prefer the one trained on PRO-ACT."""
    for name in [data] if data else ["proact", "synth"]:
        path = ROOT / "data" / "models" / f"forecast_{name}.pkl"
        if path.exists():
            return pickle.loads(path.read_bytes())  # our own artefact, never a downloaded file
    raise FileNotFoundError("no model: run `python -m core.forecast train --data synth`")


# ---------------------------------------------------------------- evaluation

def _censoring_survival(time: np.ndarray, event: np.ndarray):
    km = KaplanMeierFitter().fit(time, ~event)
    return lambda t: np.maximum(km.survival_function_at_times(t).to_numpy(), 0.05)


def brier(time: np.ndarray, event: np.ndarray, risk: np.ndarray, tau: float, g) -> float:
    """IPCW Brier score at horizon tau; risk = predicted P(event by tau)."""
    case, control = event & (time <= tau), time > tau
    return float((case * (1 - risk) ** 2 / g(time) + control * risk ** 2 / g(np.full(len(time), tau))).mean())


def auc(time: np.ndarray, event: np.ndarray, risk: np.ndarray, tau: float, g) -> float:
    """Cumulative/dynamic IPCW AUC at horizon tau."""
    case, control = event & (time <= tau), time > tau
    if not case.any() or not control.any():
        return float("nan")
    others = np.sort(risk[control])
    below = (np.searchsorted(others, risk[case], "left") + np.searchsorted(others, risk[case], "right")) / 2
    w = 1 / g(time[case])
    return float((w * below / len(others)).sum() / w.sum())


def evaluate(model: Forecaster, train: pd.DataFrame, test: pd.DataFrame) -> dict:
    x, out = features(test), {}
    first = features(test.groupby("patient_id").head(1))
    first.index = test.patient_id.drop_duplicates()
    for e in EVENTS:
        rows = test[f"{e}_at_risk"] & (test[f"{e}_time"] > 0)
        t, d = test[f"{e}_time"][rows].to_numpy(float), test[f"{e}_event"][rows].to_numpy(bool)
        g = _censoring_survival(t, d)
        s = model.survival(x[rows], e, np.array(HORIZONS, float))
        ref_rows = train[f"{e}_at_risk"] & (train[f"{e}_time"] > 0)
        ref = KaplanMeierFitter().fit(train[f"{e}_time"][ref_rows], train[f"{e}_event"][ref_rows])
        m = {"rows": int(rows.sum()), "patients": int(test.patient_id[rows].nunique()),
             "c_index": float(concordance_index(t, s[:, -1], d))}
        for i, tau in enumerate(HORIZONS):
            risk = 1 - s[:, i]
            ref_risk = np.full(len(t), 1 - ref.survival_function_at_times(tau).iloc[0])
            m[f"auc_{tau}"] = auc(t, d, risk, tau, g)
            m[f"brier_{tau}"] = brier(t, d, risk, tau, g)
            m[f"brier_reference_{tau}"] = brier(t, d, ref_risk, tau, g)
        grid = np.arange(30, 731, 30.0)
        curve = 1 - model.survival(x[rows], e, grid)
        m["integrated_brier_30_730"] = float(np.trapezoid(
            [brier(t, d, curve[:, i], tau, g) for i, tau in enumerate(grid)], grid) / (grid[-1] - grid[0]))

        # Does updating at every visit help? Compare with the first-visit forecast carried forward.
        later = rows & (test.visit_number > 1)
        t2, d2 = test[f"{e}_time"][later].to_numpy(float), test[f"{e}_event"][later].to_numpy(bool)
        g2 = _censoring_survival(t2, d2)
        x0 = first.loc[test.patient_id[later]]
        elapsed = (test.visit_day[later]
                   - test.groupby("patient_id").visit_day.transform("first")[later]).to_numpy(float)
        for tau in HORIZONS:
            times = np.unique(np.concatenate([elapsed, elapsed + tau]))
            s0 = model.survival(x0, e, times)
            idx = np.arange(len(x0))
            static = 1 - s0[idx, np.searchsorted(times, elapsed + tau)] / np.maximum(
                s0[idx, np.searchsorted(times, elapsed)], 1e-12)
            dynamic = 1 - model.survival(x[later], e, np.array([tau], float))[:, 0]
            m[f"update_auc_{tau}"] = auc(t2, d2, dynamic, tau, g2)
            m[f"static_auc_{tau}"] = auc(t2, d2, static, tau, g2)
            m[f"update_brier_{tau}"] = brier(t2, d2, dynamic, tau, g2)
            m[f"static_brier_{tau}"] = brier(t2, d2, static, tau, g2)
        out[e] = m

    # Which comes first, on first visits of patients event-free then, where one event was clearly seen first.
    head = test.groupby("patient_id").head(1)
    head = head[head.nutrition_at_risk & head.niv_at_risk]
    tn = head.nutrition_time.where(head.nutrition_event.astype(bool), np.inf)
    tr = head.niv_time.where(head.niv_event.astype(bool), np.inf)
    clear = (tn != tr)
    p = model.p_resp_first(x.loc[head.index[clear]])
    resp = (tr < tn)[clear].to_numpy()
    others = np.sort(p[~resp])
    ranks = (np.searchsorted(others, p[resp], "left") + np.searchsorted(others, p[resp], "right")) / 2
    out["which_first"] = {"patients": int(clear.sum()), "observed_resp_first": float(resp.mean()),
                          "mean_predicted": float(p.mean()), "auc": float(ranks.mean() / len(others))}
    return out


def calibration_plot(model: Forecaster, test: pd.DataFrame, path: Path, label: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    x = features(test)
    fig, axes = plt.subplots(1, 2, figsize=(9, 4.3), sharex=True, sharey=True)
    for ax, e, title in zip(axes, EVENTS, ("Nutrition event", "NIV event")):
        rows = test[f"{e}_at_risk"] & (test[f"{e}_time"] > 0)
        t, d = test[f"{e}_time"][rows], test[f"{e}_event"][rows]
        risks = 1 - model.survival(x[rows], e, np.array(HORIZONS, float))
        for i, (tau, marker) in enumerate(zip(HORIZONS, ("o", "s"))):
            bins = pd.qcut(risks[:, i], 10, labels=False, duplicates="drop")
            points = [(risks[bins == b, i].mean(),
                       1 - KaplanMeierFitter().fit(t[bins == b], d[bins == b]).survival_function_at_times(tau).iloc[0])
                      for b in np.unique(bins)]
            ax.plot(*zip(*points), marker=marker, label=f"{tau} days")
        ax.plot([0, 1], [0, 1], color="0.6", linestyle="--", linewidth=1)
        ax.set(title=title, xlabel="predicted risk", xlim=(0, 1), ylim=(0, 1))
    axes[0].set_ylabel("observed risk (Kaplan-Meier)")
    axes[0].legend(frameon=False)
    fig.suptitle(f"Calibration on held-out patients, {label}")
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)


def split_patients(lm: pd.DataFrame, seed: int = 2026, test_share: float = 0.2):
    ids = np.sort(lm.patient_id.unique())
    held = set(np.random.default_rng(seed).choice(ids, int(len(ids) * test_share), replace=False))
    mask = lm.patient_id.isin(held)
    return lm[~mask].reset_index(drop=True), lm[mask].reset_index(drop=True)


def write_model_card(data: str, lm: pd.DataFrame, train: pd.DataFrame, test: pd.DataFrame, metrics: dict) -> Path:
    """data/models/metrics_<data>.json: everything the app's Model page shows (GET /api/model), so no number there is
    typed by hand."""
    import datetime

    synthetic = data == "synth"
    card = {
        "model": MODEL_NAME,
        "data": data,
        "synthetic": synthetic,
        "label": "SYNTHETIC cohort (pipeline check, not evidence)" if synthetic else "real PRO-ACT (held-out patients)",
        "generated": datetime.datetime.now().isoformat(timespec="minutes"),
        "cohort": {"patients": int(lm.patient_id.nunique()), "landmark_rows": int(len(lm)),
                   "train_patients": int(train.patient_id.nunique()), "test_patients": int(test.patient_id.nunique())},
        "split": "patient-level 80/20, seed 2026",
        "horizons_days": list(HORIZONS),
        "outcomes": {
            "nutrition": f"first visit with weight loss >= {WEIGHT_LOSS_PCT:g}% from baseline, or ALSFRS-R swallowing <= 2",
            "niv": f"first visit with FVC < {FVC_LIMIT:g}% predicted, or orthopnea <= 3, or respiratory insufficiency <= 3",
            "note": "proxy events derived from visit data; PRO-ACT has no gastrostomy or NIV dates",
        },
        "metrics": metrics,
        "calibration_figure": f"calibration_{data}.png",
        "limitations": [
            "Outcomes are proxies; ALSFRS-R item cut-offs are assumed, weight and FVC thresholds are sourced.",
            "Internal validation on clinical-trial participants only; no external or clinic cohort.",
            "Which-comes-first uses cause-specific competing-risks models (death included when recorded; death records are incomplete across trials and same-visit events are excluded from the two-way share).",
            "Act-before date = first day with >= 25% predicted risk of either event (assumed threshold).",
            "Drivers are model associations, not causal effects. Research prototype, not a medical device.",
        ],
    }
    path = ROOT / "data" / "models" / f"metrics_{data}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(card, indent=1), encoding="utf-8")
    return path


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["train"])
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    args = ap.parse_args()

    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    model = Forecaster().fit(train, args.data)
    metrics = evaluate(model, train, test)
    label = "real PRO-ACT" if args.data == "proact" else "SYNTHETIC data"
    calibration_plot(model, test, ROOT / "paper" / "figures" / f"calibration_{args.data}.png", label)
    print(json.dumps(metrics, indent=2))
    card = write_model_card(args.data, lm, train, test, metrics)
    print(f"model card metrics: {card}")
    # The saved model uses every patient; the metrics above come from the split.
    path = ROOT / "data" / "models" / f"forecast_{args.data}.pkl"
    Forecaster().fit(lm, args.data).save(path)
    print(f"saved {path}")


if __name__ == "__main__":
    # Run through the imported module so the pickle refers to core.forecast, not __main__.
    from core.forecast import main as run

    run()
