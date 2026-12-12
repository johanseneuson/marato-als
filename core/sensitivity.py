"""Sensitivity of the results to the outcome proxy definitions (ALSFRS-R item cut-offs are [assumed]).

For each definition: re-derive events, rebuild landmarks, refit the dynamic model (core.forecast) and the first-visit
Cox (core.baseline) on the same patient split, and score them on held-out patients with core.baseline.evaluate.
core.outcomes is not edited: event_flags / INPUTS are swapped in for the duration of one variant.

Run:  python -m core.sensitivity [--data proact] [--only name,...]
"""
from __future__ import annotations

import argparse
import json
from contextlib import contextmanager
from unittest import mock

import pandas as pd

import core.outcomes as outcomes
from core.baseline import evaluate
from core.landmark import build_landmarks
from core.metrics import split_patients
from core.outcomes import EVENTS, FVC_LIMIT, WEIGHT_LOSS_PCT, weight_loss_pct

REFERENCE = {"q3": 2, "resp": 3, "nutrition_items": True, "niv_items": True}
VARIANTS = {
    "reference (q3 <= 2; q11, q12 <= 3)": {},
    "q3 <= 1": {"q3": 1},
    "q3 <= 3": {"q3": 3},
    "q11, q12 <= 2": {"resp": 2},
    "q11, q12 <= 1": {"resp": 1},
    "weight only (nutrition)": {"nutrition_items": False},
    "FVC only (NIV)": {"niv_items": False},
}


def make_flags(q3: int, resp: int, nutrition_items: bool, niv_items: bool):
    def event_flags(df: pd.DataFrame) -> pd.DataFrame:
        cols = ["weight_kg", "weight_baseline_kg", "fvc_pct_pred", "q3_swallowing", "q11_orthopnea",
                "q12_resp_insufficiency"]
        num = df.astype({c: "float64" for c in cols})
        nutrition = weight_loss_pct(num) >= WEIGHT_LOSS_PCT - 1e-9
        niv = num.fvc_pct_pred < FVC_LIMIT
        if nutrition_items:
            nutrition |= num.q3_swallowing <= q3
        if niv_items:
            niv |= (num.q11_orthopnea <= resp) | (num.q12_resp_insufficiency <= resp)
        return pd.DataFrame({"nutrition": nutrition, "niv": niv}, index=df.index)

    inputs = {"nutrition": ("weight_kg", "q3_swallowing") if nutrition_items else ("weight_kg",),
              "niv": ("fvc_pct_pred", "q11_orthopnea", "q12_resp_insufficiency") if niv_items else ("fvc_pct_pred",)}
    return event_flags, inputs


@contextmanager
def definition(**overrides):
    flags, inputs = make_flags(**(REFERENCE | overrides))
    with mock.patch.object(outcomes, "event_flags", flags), mock.patch.dict(outcomes.INPUTS, inputs):
        yield


def run_variant(visits: pd.DataFrame, data: str, **overrides) -> dict:
    with definition(**overrides):
        lm = build_landmarks(visits)
        events = outcomes.derive_events(visits)
    train, test = split_patients(lm)
    res = evaluate(train, test, data)
    out = {}
    for e in EVENTS:
        r = {"event_rate_pct": 100 * float(events[f"{e}_observed"].mean()),
             "at_first_pct": 100 * float(events[f"{e}_at_first"].mean())}
        for subset in ("first_visit", "follow_up_visits"):
            for model in ("first_visit_cox", "dynamic"):
                m = res[e][subset][model]
                r[f"{subset}/{model}"] = {"c_index": m["c_index"], "auc_365": m["auc_365"], "rows": m["rows"]}
        out[e] = r
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Outcome-definition sensitivity")
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    ap.add_argument("--only", default="", help="comma-separated variant names")
    a = ap.parse_args(argv)
    from core.forecast import ROOT

    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{a.data}_visits.parquet")
    names = [n for n in VARIANTS if not a.only or n in a.only.split(",")]
    results = {n: run_variant(visits, a.data, **VARIANTS[n]) for n in names}
    print("| definition | outcome | events % (met at first visit %) | follow-up C-index: updated vs first-visit Cox "
          "| follow-up AUC 365: updated vs Cox | first-visit C-index: updated vs Cox |")
    print("|---|---|---|---|---|---|")
    for n, res in results.items():
        for e in EVENTS:
            r = res[e]
            fu_d, fu_c = r["follow_up_visits/dynamic"], r["follow_up_visits/first_visit_cox"]
            fv_d, fv_c = r["first_visit/dynamic"], r["first_visit/first_visit_cox"]
            print(f"| {n} | {'NIV' if e == 'niv' else 'nutrition'} | {r['event_rate_pct']:.1f} ({r['at_first_pct']:.1f}) | "
                  f"{fu_d['c_index']:.2f} vs {fu_c['c_index']:.2f} | {fu_d['auc_365']:.2f} vs {fu_c['auc_365']:.2f} | "
                  f"{fv_d['c_index']:.2f} vs {fv_c['c_index']:.2f} |")
    print(json.dumps(results))


if __name__ == "__main__":
    main()
