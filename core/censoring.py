"""Censoring checks: how much do the event dates and the dropouts bend the forecast?

(1) Interval censoring. An event is dated at the first visit that meets the criterion, but it happened between the
previous assessed visit and that one. We refit with the event at the midpoint, and with a proper interval-censored
Weibull (lifelines fit_interval_censoring, bounds = previous assessed visit and event visit).
(2) Informative dropout. People who worsen may leave the trial, so censoring is optimistic. We compare the ALSFRS-R
slope over the last 2 visits of dropouts with completers and event patients, then relabel steep-decline dropouts as
events at last visit + 90 days and see how much the risks and the C-index move.

The production model (core/forecast.py) is not changed. Same seed-2026 patient split as core.forecast.

    python -m core.censoring --data synth|proact [--boot 200] [--no-interval]
"""
from __future__ import annotations

import argparse
import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines import KaplanMeierFitter, WeibullAFTFitter
from lifelines.utils import concordance_index
from scipy.stats import mannwhitneyu

from core.competing import decile_error, load_deaths
from core.forecast import Forecaster, _quantile, features, split_patients
from core.landmark import MONTH, build_landmarks
from core.outcomes import EVENTS, INPUTS, derive_events

ROOT = Path(__file__).resolve().parent.parent
TAU = 365  # horizon for the C-index and calibration
GRID = np.arange(0, 3651, 10.0)
DROPOUT_SHARE = 0.5  # dropout: no event and last visit before this share of the cohort's typical follow-up
TYPICAL_QUANTILE = 0.75  # typical follow-up = this quantile of last-visit days (PRO-ACT has no trial id) [assumed]
MIN_GAP = 14  # days between the last two visits needed for a slope
DEATH_WINDOW = 180
EXTRA_DAYS = 90  # sensitivity: steep dropouts become events this long after their last visit
STEEP_QUANTILE = 0.25  # steep = slope at or below this quantile of completers' slopes [assumed]
MODELS = {"visit": "event at event visit (production dating)", "midpoint": "event at midpoint of the gap",
          "interval": "interval-censored Weibull"}


# ---------------------------------------------------------------- labels

def patient_events(visits: pd.DataFrame) -> pd.DataFrame:
    """derive_events plus `<e>_prev` (last assessed visit before the event visit) and the last visit day."""
    ev = derive_events(visits)
    for e in EVENTS:
        assessed = visits[visits[list(INPUTS[e])].notna().any(axis=1)][["patient_id", "visit_day"]]
        day = assessed.patient_id.map(ev[f"{e}_day"])
        before = assessed.visit_day[assessed.visit_day < day].groupby(assessed.patient_id[assessed.visit_day < day]).max()
        known = ev[f"{e}_observed"] & ~ev[f"{e}_at_first"]
        ev[f"{e}_prev"] = before.reindex(ev.index).where(known)
    ev["last_day"] = visits.groupby("patient_id").visit_day.max().reindex(ev.index).astype(float)
    return ev


def relabel(lm: pd.DataFrame, ev: pd.DataFrame, suffix: str, lower: bool = False) -> pd.DataFrame:
    """Add `<e>_time<suffix>` and `<e>_event<suffix>` from patient-level event days (same rule as build_landmarks)."""
    for e in EVENTS:
        day = lm.patient_id.map(ev[f"{e}_day"])
        observed = lm.patient_id.map(ev[f"{e}_observed"]).astype(bool)
        at_risk = day.notna() & ~(observed & (day <= lm.visit_day))
        lm[f"{e}_time{suffix}"] = np.where(at_risk, np.maximum(day - lm.visit_day, 0), np.nan)
        lm[f"{e}_event{suffix}"] = at_risk & observed
        if lower:  # interval bounds, relative to the landmark visit
            prev = lm.patient_id.map(ev[f"{e}_prev"])
            lm[f"{e}_lower{suffix}"] = np.where(at_risk & prev.notna(), np.maximum(prev - lm.visit_day, 0), np.nan)
    return lm


def midpoint_events(ev: pd.DataFrame) -> pd.DataFrame:
    out = ev.copy()
    for e in EVENTS:
        out[f"{e}_day"] = ev[f"{e}_prev"].add(ev[f"{e}_day"]).div(2).fillna(ev[f"{e}_day"])
    return out


def add_labels(lm: pd.DataFrame, ev: pd.DataFrame) -> pd.DataFrame:
    lm = lm.copy()
    relabel(lm, ev, "_visit", lower=True)
    relabel(lm, midpoint_events(ev), "_midpoint")
    return lm


# ---------------------------------------------------------------- models

class Refit(Forecaster):
    """Forecaster whose outcome models are fitted on chosen label columns (production code path untouched)."""

    def fit(self, lm: pd.DataFrame, data: str, suffix: str = "", interval: bool = False) -> Refit:
        self.data = data
        x = features(lm)
        self.medians = x.median().fillna(0)
        x = x.fillna(self.medians)
        self.mean, self.std = x.mean(), x.std().replace(0, 1)
        z = (x - self.mean) / self.std
        for e in EVENTS:
            t, d = lm[f"{e}_time{suffix}"], lm[f"{e}_event{suffix}"]
            rows = t.notna() & (t > 0)
            train = z[rows].copy()
            if interval:
                # event: between the previous assessed visit and the event visit; censored: beyond the last visit
                lo = lm[f"{e}_lower{suffix}"][rows].fillna(0).clip(lower=0.5).clip(upper=t[rows] - 0.25)
                train["lo"] = np.where(d[rows], lo, t[rows])
                train["hi"] = np.where(d[rows], t[rows], np.inf)
                with warnings.catch_warnings():  # Hessian notes on the standard errors; we only use point estimates
                    warnings.simplefilter("ignore")
                    self.models[e] = WeibullAFTFitter(penalizer=self.penalizer).fit_interval_censoring(train, "lo", "hi")
            else:
                train["T"], train["E"] = t[rows], d[rows]
                self.models[e] = WeibullAFTFitter(penalizer=self.penalizer).fit(train, "T", "E")
        return self


# ---------------------------------------------------------------- scoring

def _stats(t: np.ndarray, d: np.ndarray, risk: np.ndarray) -> dict[str, float]:
    """C-index on the 365-day risk and calibration in the large (mean predicted minus Kaplan-Meier observed risk)."""
    observed = 1 - KaplanMeierFitter().fit(t, d).survival_function_at_times(TAU).iloc[0]
    return {"c_index": float(concordance_index(t, -risk, d)), "predicted": float(risk.mean()),
            "observed": float(observed), "calib_gap": float(risk.mean() - observed)}


def score(test: pd.DataFrame, event: str, specs: dict[str, tuple[Forecaster, str]], boot: int, seed: int = 2026) -> dict:
    """specs: name -> (model, label suffix). Every spec is scored on the same rows. Bootstrap resamples patients; paired
    changes are against the first spec."""
    rows = np.ones(len(test), bool)
    for _, sfx in specs.values():
        rows &= (test[f"{event}_time{sfx}"].notna() & (test[f"{event}_time{sfx}"] > 0)).to_numpy()
    sub = test[rows].reset_index(drop=True)
    x = features(sub)
    surv = {n: m.survival(x, event, GRID) for n, (m, _) in specs.items()}
    risk = {n: 1 - s[:, np.searchsorted(GRID, TAU)] for n, s in surv.items()}
    labels = {n: (sub[f"{event}_time{s}"].to_numpy(float), sub[f"{event}_event{s}"].to_numpy(bool))
              for n, (_, s) in specs.items()}
    first = next(iter(specs))
    out: dict = {"rows": int(len(sub)), "patients": int(sub.patient_id.nunique())}
    for n in specs:
        t, d = labels[n]
        s = _stats(t, d, risk[n])
        s["ece"] = float(decile_error(risk[n], lambda m, t=t, d=d: 1 - KaplanMeierFitter().fit(t[m], d[m])
                                      .survival_function_at_times(TAU).iloc[0])[0])
        medians = [_quantile(c, 0.5) for c in surv[n]]
        s["median_predicted_days"] = float(np.median(medians))
        s["median_observed_event_days"] = float(np.median(t[d])) if d.any() else float("nan")
        out[n] = s

    groups = list(sub.groupby("patient_id").indices.values())
    rng = np.random.default_rng(seed)
    draws: dict[str, list] = {n: [] for n in specs}
    for _ in range(boot):
        k = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        if not all(labels[n][1][k].any() for n in specs):
            continue
        for n in specs:
            draws[n].append(_stats(labels[n][0][k], labels[n][1][k], risk[n][k]))
    if boot:
        def interval(v):
            return [float(q) for q in np.nanpercentile(v, [2.5, 97.5])]
        for n in specs:
            for key in ("c_index", "calib_gap", "predicted"):
                out[n][f"{key}_ci95"] = interval([r[key] for r in draws[n]])
            if n != first:
                for key in ("c_index", "calib_gap", "predicted"):
                    diff = np.array([r[key] for r in draws[n]]) - np.array([r[key] for r in draws[first]])
                    out[n][f"{key}_change"] = out[n][key] - out[first][key]
                    out[n][f"{key}_change_ci95"] = interval(diff)
    for n in specs:
        if n != first:
            out[n]["mean_abs_risk_change"] = float(np.abs(risk[n] - risk[first]).mean())
    return out


# ---------------------------------------------------------------- part 1

def gaps(visits: pd.DataFrame, ev: pd.DataFrame) -> dict:
    """Visit spacing, overall and across the interval that contains each observed event."""
    v = visits.sort_values(["patient_id", "visit_day"])
    step = v.groupby("patient_id").visit_day.diff().dropna()
    out = {"all_visits_median_gap_days": float(step.median()), "all_visits_mean_gap_days": float(step.mean())}
    for e in EVENTS:
        g = (ev[f"{e}_day"] - ev[f"{e}_prev"]).dropna()
        out[e] = {"events_with_interval": int(len(g)), "median_gap_days": float(g.median()),
                  "iqr_gap_days": [float(g.quantile(.25)), float(g.quantile(.75))],
                  "median_midpoint_shift_days": float(g.median() / 2)}
    return out


def interval_check(train: pd.DataFrame, test: pd.DataFrame, data: str, boot: int, interval: bool) -> dict:
    models = {"visit": Refit().fit(train, data, "_visit"), "midpoint": Refit().fit(train, data, "_midpoint")}
    if interval:
        models["interval"] = Refit().fit(train, data, "_visit", interval=True)
    res: dict = {}
    for e in EVENTS:
        res[e] = {}
        for label in ("visit", "midpoint"):
            specs = {n: (m, f"_{label}") for n, m in models.items()}
            res[e][f"scored_against_{label}_dates"] = score(test, e, specs, boot)
    return res


# ---------------------------------------------------------------- part 2

def last_two_slope(visits: pd.DataFrame, stop: pd.Series) -> pd.Series:
    """ALSFRS-R points per month over the last 2 scored visits up to each patient's stop day (NaN if gap < MIN_GAP)."""
    v = visits[visits.alsfrs_total.notna()].sort_values(["patient_id", "visit_day"])
    v = v[v.visit_day <= v.patient_id.map(stop)]
    last = v.groupby("patient_id").tail(2)
    g = last.groupby("patient_id")
    days, total = g.visit_day.agg(["first", "last"]), g.alsfrs_total.agg(["first", "last"])
    gap = days["last"] - days["first"]
    slope = (total["last"] - total["first"]) / (gap / MONTH)
    return slope.where(gap >= MIN_GAP)


def dropout_groups(visits: pd.DataFrame, ev: pd.DataFrame, event: str, deaths: pd.Series) -> pd.DataFrame:
    typical = ev.last_day.quantile(TYPICAL_QUANTILE)
    limit = DROPOUT_SHARE * typical
    observed = ev[f"{event}_observed"]
    group = np.where(observed, "event", np.where(ev.last_day < limit, "dropout", "completer"))
    stop = ev.last_day.where(~observed, ev[f"{event}_day"])
    out = pd.DataFrame({"group": group, "slope": last_two_slope(visits, stop).reindex(ev.index)}, index=ev.index)
    out["last_day"] = ev.last_day
    out["died_soon"] = (out.index.map(deaths) - ev.last_day).between(0, DEATH_WINDOW) if len(deaths) else np.nan
    out.attrs.update(typical=float(typical), limit=float(limit))
    return out


def dropout_summary(g: pd.DataFrame, boot: int, seed: int = 2026) -> dict:
    out: dict = {"typical_followup_days": g.attrs["typical"], "dropout_if_last_visit_before_day": g.attrs["limit"]}
    for name, sub in g.groupby("group"):
        s = sub.slope.dropna()
        out[name] = {"patients": int(len(sub)), "with_slope": int(len(s)), "median_slope": float(s.median()),
                     "iqr": [float(s.quantile(.25)), float(s.quantile(.75))],
                     "median_last_visit_day": float(sub.last_day.median())}
        if sub.died_soon.notna().any():
            out[name]["died_within_window_pct"] = float(100 * sub.died_soon.astype(bool).mean())
    a, b = g[g.group == "dropout"].slope.dropna().to_numpy(), g[g.group == "completer"].slope.dropna().to_numpy()
    out["dropout_vs_completer"] = {"median_difference": float(np.median(a) - np.median(b)),
                                   "p_mannwhitney": float(mannwhitneyu(a, b).pvalue)}
    if boot:
        rng = np.random.default_rng(seed)
        diff = [np.median(rng.choice(a, len(a))) - np.median(rng.choice(b, len(b))) for _ in range(boot)]
        out["dropout_vs_completer"]["median_difference_ci95"] = [float(q) for q in np.percentile(diff, [2.5, 97.5])]
    return out


def steep_dropouts(groups: dict[str, pd.DataFrame]) -> dict[str, tuple[pd.Index, float]]:
    out = {}
    for e, g in groups.items():
        cut = float(g[g.group == "completer"].slope.quantile(STEEP_QUANTILE))
        out[e] = (g.index[(g.group == "dropout") & (g.slope <= cut)], cut)
    return out


def sensitivity_events(ev: pd.DataFrame, steep: dict[str, pd.Index]) -> pd.DataFrame:
    out = ev.copy()
    for e, (ids, _) in steep.items():
        out.loc[ids, f"{e}_day"] = ev.loc[ids, "last_day"] + EXTRA_DAYS
        out.loc[ids, f"{e}_observed"] = True
    return out


def dropout_check(visits: pd.DataFrame, ev: pd.DataFrame, train: pd.DataFrame, test: pd.DataFrame, data: str,
                  boot: int, deaths: pd.Series) -> dict:
    groups = {e: dropout_groups(visits, ev, e, deaths) for e in EVENTS}
    steep = steep_dropouts(groups)
    alt = sensitivity_events(ev, steep)
    train, test = train.copy(), test.copy()
    for part in (train, test):
        relabel(part, alt, "_dropout")
    base, sens = Refit().fit(train, data, "_visit"), Refit().fit(train, data, "_dropout")
    res: dict = {}
    for e in EVENTS:
        n_steep, cut = steep[e]
        res[e] = {"slopes": dropout_summary(groups[e], boot),
                  "steep_rule": {"slope_at_or_below": cut, "patients_relabelled": int(len(n_steep)),
                                 "share_of_dropouts_pct": float(100 * len(n_steep) / max((groups[e].group == "dropout").sum(), 1))},
                  "scored": score(test, e, {"baseline_original_labels": (base, "_visit"),
                                            "baseline_altered_labels": (base, "_dropout"),
                                            "refit_altered_labels": (sens, "_dropout")}, boot)}
    return res


# ---------------------------------------------------------------- report

def _ci(m: dict, key: str, fmt: str = ".2f") -> str:
    ci = m.get(f"{key}_ci95")
    return format(m[key], fmt) + (f" ({format(ci[0], fmt)} to {format(ci[1], fmt)})" if ci else "")


def _chg(m: dict, key: str) -> str:
    ci = m.get(f"{key}_change_ci95")
    return f"{m[f'{key}_change']:+.3f} ({ci[0]:+.3f} to {ci[1]:+.3f})" if ci else "-"


def interval_table(res: dict) -> str:
    lines = ["| outcome | scored against | model | C-index 365 d (95% CI) | C change vs visit model | predicted 365 d risk | "
             "observed (KM) | calibration gap (95% CI) | decile error | median predicted days |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    for e in EVENTS:
        for label, r in res[e].items():
            for n in MODELS:
                if n in r:
                    m = r[n]
                    lines.append(f"| {e} | {label.split('_')[2]} dates ({r['rows']} rows / {r['patients']} pts) | {n} | "
                                 f"{_ci(m, 'c_index')} | {_chg(m, 'c_index')} | {m['predicted']:.3f} | {m['observed']:.3f} | "
                                 f"{_ci(m, 'calib_gap', '+.3f')} | {m['ece']:.3f} | {m['median_predicted_days']:.0f} |")
    return "\n".join(lines)


def slope_table(res: dict) -> str:
    lines = ["| outcome | group | patients (with slope) | median last-visit day | median slope pts/month (IQR) | "
             "died within 180 d of last visit |", "|---|---|---|---|---|---|"]
    for e in EVENTS:
        s = res[e]["slopes"]
        for name in ("completer", "dropout", "event"):
            g = s[name]
            died = f"{g['died_within_window_pct']:.1f}%" if "died_within_window_pct" in g else "n/a"
            lines.append(f"| {e} | {name} | {g['patients']} ({g['with_slope']}) | {g['median_last_visit_day']:.0f} | "
                         f"{g['median_slope']:+.2f} ({g['iqr'][0]:+.2f} to {g['iqr'][1]:+.2f}) | {died} |")
        d = s["dropout_vs_completer"]
        ci = d.get("median_difference_ci95")
        lines.append(f"| {e} | dropout minus completer | | | {d['median_difference']:+.2f}"
                     + (f" ({ci[0]:+.2f} to {ci[1]:+.2f})" if ci else "") + f", Mann-Whitney p={d['p_mannwhitney']:.2g} | |")
    return "\n".join(lines)


def sensitivity_table(res: dict) -> str:
    lines = ["| outcome | steep dropouts relabelled | scoring | C-index 365 d (95% CI) | predicted 365 d risk (95% CI) | "
             "observed (KM) | calibration gap | mean abs risk change | median predicted days |",
             "|---|---|---|---|---|---|---|---|---|"]
    for e in EVENTS:
        r, rule = res[e]["scored"], res[e]["steep_rule"]
        for n in ("baseline_original_labels", "baseline_altered_labels", "refit_altered_labels"):
            m = r[n]
            move = f"{m['mean_abs_risk_change']:.3f}" if "mean_abs_risk_change" in m else "-"
            lines.append(f"| {e} | {rule['patients_relabelled']} ({rule['share_of_dropouts_pct']:.0f}% of dropouts; slope <= "
                         f"{rule['slope_at_or_below']:+.2f}) | {n} | {_ci(m, 'c_index')} | {_ci(m, 'predicted', '.3f')} | "
                         f"{m['observed']:.3f} | {m['calib_gap']:+.3f} | {move} | {m['median_predicted_days']:.0f} |")
    return "\n".join(lines)


def run(visits: pd.DataFrame, data: str, boot: int, interval: bool, deaths: pd.Series) -> dict:
    ev = patient_events(visits)
    lm = add_labels(build_landmarks(visits), ev)
    train, test = split_patients(lm)
    return {"data": data, "boot": boot, "gaps": gaps(visits, ev), "interval_censoring": interval_check(train, test, data, boot, interval),
            "dropout": dropout_check(visits, ev, train, test, data, boot, deaths)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    ap.add_argument("--no-interval", action="store_true", help="skip the lifelines interval-censored fit")
    args = ap.parse_args()
    if args.data == "synth":
        from core.synth import generate, to_frame

        visits, deaths = to_frame(generate(2000)), pd.Series(dtype=float)  # same cohort as `core.synth` defaults
    else:
        visits = pd.read_parquet(ROOT / "data" / "processed" / "proact_visits.parquet")
        deaths = load_deaths(ROOT / "data" / "raw" / "proact")
    res = run(visits, args.data, args.boot, not args.no_interval, deaths)
    path = ROOT / "data" / "models" / f"censoring_{args.data}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(res, indent=2))
    print("SYNTHETIC data (pipeline check, not evidence)" if args.data == "synth" else "real PRO-ACT, held-out patients")
    print("\nVisit spacing:", json.dumps(res["gaps"], indent=1))
    print("\n(1) Interval censoring\n" + interval_table(res["interval_censoring"]))
    print("\n(2a) ALSFRS-R slope over the last 2 visits\n" + slope_table(res["dropout"]))
    print("\n(2b) Sensitivity: steep dropouts as events at last visit + 90 d\n" + sensitivity_table(res["dropout"]))
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
