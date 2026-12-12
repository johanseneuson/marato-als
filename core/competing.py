"""Which comes first as competing risks: nutrition proxy, NIV proxy (and both at one visit), with death.

Cause-specific Weibull models (each censors at the other causes) give a cumulative incidence per patient. It is compared
with the independence product of the two marginal survival curves fitted separately without death.
Observed frequencies come from the Aalen-Johansen estimator on the held-out patients.

Death counts as the first event only if it falls within DEATH_GAP days of the last assessment: after a longer gap a
proxy may have happened unseen, so the row is censored at that assessment [assumed].

    python -m core.competing --data synth|proact     # synthetic data has no deaths
"""
from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines import WeibullAFTFitter

from core.eval_order import auc
from core.forecast import GRID, Forecaster, features, split_patients
from core.landmark import build_landmarks

ROOT = Path(__file__).resolve().parent.parent
CENSORED, NUTRITION, NIV, SAME, DEATH = range(5)
CAUSES = {"nutrition": NUTRITION, "niv": NIV, "same": SAME, "death": DEATH}
DEATH_GAP = 90
HORIZONS = (180, 365, 730)


def load_deaths(src: Path) -> pd.Series:
    """patient_id -> trial day of death, from PRO-ACT's death form; empty without one."""
    path = next(iter(sorted(src.glob("*DEATH*.csv"))), None) if src.exists() else None
    if path is None:
        return pd.Series(dtype=float)
    d = pd.read_csv(path, encoding="utf-8-sig")
    d = d[(d.Subject_Died == "Yes") & d.Death_Days.notna()]
    return d.assign(subject_id=d.subject_id.astype(str)).groupby("subject_id").Death_Days.min()


def first_events(lm: pd.DataFrame, deaths: pd.Series) -> pd.DataFrame:
    """Per landmark row event-free for both proxies: days to the first event and its cause (0 = censored)."""
    tn, tr = lm.nutrition_time.astype(float), lm.niv_time.astype(float)
    en, er = lm.nutrition_event.astype(bool), lm.niv_event.astype(bool)
    rows = lm.nutrition_at_risk.astype(bool) & lm.niv_at_risk.astype(bool) & (tn > 0) & (tr > 0)
    end = np.minimum(tn, tr)  # up to here both proxies have been looked for
    nutrition, niv = en & (tn <= end), er & (tr <= end)
    cause = pd.Series(CENSORED, index=lm.index)
    cause[nutrition], cause[niv], cause[nutrition & niv] = NUTRITION, NIV, SAME
    died = lm.patient_id.map(deaths).astype(float) - lm.visit_day
    dead = (cause == CENSORED) & (died > 0) & (died <= end + DEATH_GAP)
    cause[dead] = DEATH
    time = end.where(~dead, np.maximum(died, end))
    return pd.DataFrame({"time": time[rows], "cause": cause[rows]})


def aalen_johansen(time: np.ndarray, cause: np.ndarray, tau: float) -> dict[int, float]:
    """Cumulative incidence of each cause by tau."""
    times = np.sort(time)
    at = np.unique(time[(cause != CENSORED) & (time <= tau)])
    at_risk = len(times) - np.searchsorted(times, at, "left")
    counts = {k: np.array([0.0] * len(at)) for k in CAUSES.values()}
    for k in counts:
        t_k = np.sort(time[cause == k])
        counts[k] = (np.searchsorted(t_k, at, "right") - np.searchsorted(t_k, at, "left")).astype(float)
    total = sum(counts.values())
    before = np.concatenate([[1.0], np.cumprod(1 - total / at_risk)[:-1]]) if len(at) else np.array([])
    return {k: float((before * c / at_risk).sum()) for k, c in counts.items()}


MIN_CAUSE_EVENTS = 30


def fit_cause_models(z: pd.DataFrame, events: pd.DataFrame, penalizer: float = 0.01) -> dict[str, WeibullAFTFitter]:
    """Fit one cause-specific Weibull AFT model per cause with enough events; rare causes are left out."""
    zc = z.loc[events.index]
    models: dict[str, WeibullAFTFitter] = {}
    for name, code in CAUSES.items():
        hit = events.cause == code
        if hit.sum() >= MIN_CAUSE_EVENTS:
            models[name] = WeibullAFTFitter(penalizer=penalizer).fit(zc.assign(T=events.time, E=hit), "T", "E")
    return models


def fit_causes(model: Forecaster, train: pd.DataFrame, events: pd.DataFrame) -> Forecaster:
    """A copy of the fitted forecaster whose models are cause-specific; causes too rare to fit are left out."""
    z = (features(train).fillna(model.medians) - model.mean) / model.std
    out = copy.copy(model)
    out.models = fit_cause_models(z, events, model.penalizer)
    return out


def incidence(survivals: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """Cumulative incidence on GRID from cause-specific survival curves (rows x grid)."""
    out = {}
    for name, s in survivals.items():
        others = np.ones_like(s)
        for other, o in survivals.items():
            if other != name:
                others = others * o
        step = (s[:, :-1] - s[:, 1:]) * (others[:, :-1] + others[:, 1:]) / 2
        out[name] = np.concatenate([np.zeros((len(s), 1)), np.cumsum(step, axis=1)], axis=1)
    return out


def predictions(current: Forecaster, causes: Forecaster, x: pd.DataFrame) -> dict[str, dict]:
    """Per method: P(nutrition first by tau) and P(NIV first by tau) per row."""
    out = {}
    for method, m, names in (("current", current, ("nutrition", "niv")), ("competing", causes, tuple(causes.models))):
        f = incidence({n: m.survival(x, n, GRID) for n in names})
        out[method] = {n: {tau: f[n][:, np.searchsorted(GRID, tau)] for tau in HORIZONS} for n in ("nutrition", "niv")}
        out[method]["p_niv_first"] = f["niv"][:, -1] / np.maximum(f["niv"][:, -1] + f["nutrition"][:, -1], 1e-12)
    return out


def decile_error(predicted: np.ndarray, observed_of) -> tuple[float, list]:
    """Mean |predicted - observed| over predicted deciles, weighted by size; observed_of(mask) gives the frequency."""
    bins = pd.qcut(predicted, 10, labels=False, duplicates="drop")
    points = [(float(predicted[bins == b].mean()), float(observed_of(bins == b)), int((bins == b).sum()))
              for b in np.unique(bins)]
    total = sum(n for *_, n in points)
    return sum(n * abs(p - o) for p, o, n in points) / total, points


def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str, deaths: pd.Series, boot: int = 200,
             seed: int = 2026) -> dict:
    current = Forecaster().fit(train, data, deaths=deaths)
    train_events = first_events(train, deaths)
    causes = copy.copy(current)
    causes.models = current.cause_models
    events = first_events(test, deaths)
    rows = test.loc[events.index]
    pred = predictions(current, causes, features(test).loc[events.index])
    time, cause, ids = events.time.to_numpy(float), events.cause.to_numpy(), rows.patient_id.to_numpy()
    first = (rows.visit_number == rows.groupby("patient_id").visit_number.transform("min")).to_numpy()

    out = {"deaths_known_patients": int(rows.patient_id[rows.patient_id.isin(deaths.index)].nunique()),
           "train_causes": {n: int((train_events.cause == c).sum()) for n, c in CAUSES.items()},
           "test_causes": {n: int((events.cause == c).sum()) for n, c in CAUSES.items()},
           "causes_modelled": list(causes.models)}
    for label, keep in (("all_visits", np.ones(len(rows), bool)), ("first_visit", first)):
        res = {"rows": int(keep.sum()), "patients": int(pd.Series(ids[keep]).nunique())}
        known = keep & np.isin(cause, [NUTRITION, NIV])
        y, g = cause[known] == NIV, ids[known]
        res["known_order_rows"] = int(known.sum())
        for method, p in pred.items():
            m = {"auc": auc(p["p_niv_first"][known], y)}
            for name, code in (("nutrition", NUTRITION), ("niv", NIV)):
                for tau in HORIZONS:
                    q = p[name][tau][keep]
                    error, _ = decile_error(q, lambda b: aalen_johansen(time[keep][b], cause[keep][b], tau)[code])
                    m[f"{name}_{tau}"] = {"mean_predicted": float(q.mean()),
                                          "observed": aalen_johansen(time[keep], cause[keep], tau)[code],
                                          "decile_error": error}

            def share(b):  # observed share of NIV among proxy-first patients by the longest horizon
                f = aalen_johansen(time[keep][b], cause[keep][b], HORIZONS[-1])
                return f[NIV] / max(f[NIV] + f[NUTRITION], 1e-12)

            error, points = decile_error(p["p_niv_first"][keep], share)
            m["p_niv_first"] = {"mean_predicted": float(p["p_niv_first"][keep].mean()),
                                "observed": share(np.ones(keep.sum(), bool)), "decile_error": error, "deciles": points}
            res[method] = m

        rng = np.random.default_rng(seed)
        members = [np.flatnonzero(g == i) for i in pd.unique(g)]
        gaps, values = [], {m: [] for m in pred}
        for _ in range(boot):
            k = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
            for m in pred:
                values[m].append(auc(pred[m]["p_niv_first"][known][k], y[k]))
            gaps.append(values["competing"][-1] - values["current"][-1])
        if boot:
            for m in pred:
                res[m]["auc_ci95"] = [float(v) for v in np.percentile(values[m], [2.5, 97.5])]
            res["auc_gain_ci95"] = [float(v) for v in np.percentile(gaps, [2.5, 97.5])]
        out[label] = res
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args(argv)
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    deaths = load_deaths(ROOT / "data" / "raw" / "proact") if args.data == "proact" else pd.Series(dtype=float)
    print(json.dumps(evaluate(train, test, args.data, deaths, args.boot), indent=2))


if __name__ == "__main__":
    main()
