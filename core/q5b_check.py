"""Check the nutrition proxy against the one real gastrostomy marker in PRO-ACT.

ALSFRS-R item 5 has two versions, "Q5a_Cutting_without_Gastrostomy" and "Q5b_Cutting_with_Gastrostomy". A visit
answered with Q5b and not Q5a is read as "feeding tube in place" [assumed from the column names]; rows filling both
are ambiguous and ignored (the sensitivity line counts any Q5b answer instead). The date is when the tube was first
seen, not when it was placed.

    python -m core.q5b_check --data proact
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines.utils import concordance_index

from core.forecast import Forecaster, features, split_patients
from core.landmark import build_landmarks
from core.outcomes import derive_events

ROOT = Path(__file__).resolve().parent.parent
A, B = "Q5a_Cutting_without_Gastrostomy", "Q5b_Cutting_with_Gastrostomy"


def tube_days(alsfrs: pd.DataFrame, strict: bool = True) -> pd.Series:
    """patient_id -> first trial day with a Q5b answer (and, if strict, no Q5a answer on that row)."""
    seen = alsfrs[B].notna() & alsfrs.ALSFRS_Delta.notna() & (alsfrs[A].isna() if strict else True)
    d = alsfrs[seen]
    return d.assign(subject_id=d.subject_id.astype(str)).groupby("subject_id").ALSFRS_Delta.min()


def timing(events: pd.DataFrame, tubes: pd.Series) -> dict:
    """How the proxy relates to the first tube visit, in patients whose tube appears after their first visit."""
    tube = tubes.reindex(events.index)
    later = events[tube.notna() & (tube > events.first_day)]
    tube = tube.loc[later.index]
    proxy = later.nutrition_day.where(later.nutrition_observed.astype(bool))
    lead = (tube - proxy).dropna()
    return {
        "patients": len(events), "with_tube": int(events.index.isin(tubes.index).sum()),
        "tube_at_first_visit": int((tubes.reindex(events.index) <= events.first_day).sum()),
        "tube_after_first_visit": len(later),
        "proxy_before_tube_pct": 100 * float((proxy < tube).mean()),
        "same_visit_pct": 100 * float((proxy == tube).mean()),
        "proxy_after_tube_pct": 100 * float((proxy > tube).mean()),
        "proxy_never_pct": 100 * float(proxy.isna().mean()),
        "days_proxy_before_tube_median": float(lead.median()),
        "days_proxy_before_tube_iqr": [float(lead.quantile(.25)), float(lead.quantile(.75))],
    }


def c_index(model: Forecaster, test: pd.DataFrame, tubes: pd.Series, boot: int = 200, seed: int = 2026) -> dict:
    """Does the forecast (risk of the nutrition proxy within 365 days) also rank who gets a tube sooner?"""
    last = test.groupby("patient_id").visit_day.transform("max")
    tube = test.patient_id.map(tubes).astype(float)
    time = tube.where(tube.notna(), last) - test.visit_day
    usable = test.nutrition_at_risk.astype(bool) & (time > 0)  # rows where the app forecasts, before any tube
    score = model.survival(features(test)[usable], "nutrition", np.array([365.0]))[:, 0]
    rows, out = test[usable], {}
    t, d = time[usable].to_numpy(float), tube[usable].notna().to_numpy()
    first = (rows.visit_number == 1).to_numpy()
    for label, keep in (("first_visit", first), ("all_visits", np.ones(len(rows), bool))):
        k = np.flatnonzero(keep)
        ids = rows.patient_id.to_numpy()[k]
        members = [k[ids == i] for i in pd.unique(ids)]
        rng, draws = np.random.default_rng(seed), []
        for _ in range(boot):
            pick = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
            draws.append(concordance_index(t[pick], score[pick], d[pick]))
        out[label] = {"rows": len(k), "patients": len(members), "with_tube": int(len(np.unique(ids[d[k]]))),
                      "c_index": float(concordance_index(t[k], score[k], d[k])),
                      "ci95": [float(q) for q in np.percentile(draws, [2.5, 97.5])] if boot else []}
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["proact"], default="proact")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args(argv)
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet")
    raw = next((ROOT / "data" / "raw" / "proact").glob("*ALSFRS*.csv"))
    alsfrs = pd.read_csv(raw, encoding="utf-8-sig", low_memory=False)
    events = derive_events(visits)
    lm = build_landmarks(visits)
    train, test = split_patients(lm)
    model = Forecaster().fit(train, args.data)
    out = {}
    for label, strict in (("q5b_only", True), ("any_q5b", False)):
        tubes = tube_days(alsfrs, strict)
        out[label] = {"timing": timing(events, tubes), "c_index": c_index(model, test, tubes, args.boot)}
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
