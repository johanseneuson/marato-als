"""Re-run the analyses and check every headline number against paper/results/. Writes no figures, models or files.

    python scripts/repro.py                  # real data: PRO-ACT, and VOC-ALS if present (several minutes)
    python scripts/repro.py --data synth     # smoke test that the analyses run; no published numbers to compare

Exit code 1 if a number differs from the published one, or a published one is no longer in its results file.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core import baseline, decision_curve, eval_order, lead_time, naive_slope, outcomes, vocals  # noqa: E402
from core.forecast import Forecaster, evaluate, split_patients  # noqa: E402
from core.landmark import build_landmarks  # noqa: E402

E = ("nutrition", "niv")


def compute(data: str) -> dict[str, tuple[str, str]]:
    """key -> (value as published, results file)."""
    out: dict[str, tuple[str, str]] = {}

    def put(key, value, spec, source):
        out[key] = (format(value, spec), source)

    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{data}_visits.parquet")
    lm = build_landmarks(visits)
    train, test = split_patients(lm)

    print("cohort ...", flush=True)
    cohort = outcomes.summarize(outcomes.derive_events(visits))
    for e in E:
        put(f"km_median_days.{e}", cohort[f"{e}_km_median_days"], ".0f", "T6")

    print("forecast ...", flush=True)
    model = Forecaster().fit(train, data)
    m = evaluate(model, train, test)
    for e in E:
        put(f"c_index.{e}", m[e]["c_index"], ".2f", "T7")
        put(f"auc_180.{e}", m[e]["auc_180"], ".2f", "T7")
        put(f"brier_365.{e}", m[e]["brier_365"], ".3f", "T7")

    print("baselines ...", flush=True)
    base = baseline.evaluate(train, test, data)
    for e in E:
        put(f"follow_up_c.updated.{e}", base[e]["follow_up_visits"]["dynamic"]["c_index"], ".2f", "T8")
        put(f"follow_up_c.first_visit_cox.{e}", base[e]["follow_up_visits"]["first_visit_cox"]["c_index"], ".2f", "T8")
    naive = naive_slope.compare(model, test, boot=0)
    for e in E:
        put(f"straight_line_c.{e}", naive[e]["all_visits"]["since_onset"]["c_index"], ".2f", "T140")

    print("which comes first ...", flush=True)
    eval_order.plot = lambda *a, **k: None  # committed figures stay as they are
    put("which_first_auc", eval_order.run(data, boot=20)[0]["auc"], ".2f", "T71")

    print("decision curve ...", flush=True)
    for r in decision_curve.run(data, boot=20):
        if r["horizon_days"] == 365:
            at = r["at_act_risk"]
            gain = at["model"] - max(at["everyone"], 0)
            put(f"net_benefit_gain_365.{r['outcome']}", gain, ".3f", "T79")

    print("lead time ...", flush=True)
    lead, _ = lead_time.run(data)
    put("lead_days_median", lead["updated every visit"]["lead_days_median"], ".0f", "T113")
    at_third = next(s for s in lead["sweep"]["updated every visit"] if s["risk"] == 0.075)
    put("warned_pct_at_a_third_false", at_third["warned_before_event_pct"], ".1f", "T113")

    folder = ROOT / "data" / "raw" / "vocals"
    if data == "proact" and any(folder.glob("*_rhythm*.wav")):  # the recordings, not only the spreadsheet
        print("voice (VOC-ALS) ...", flush=True)
        voice = vocals.analyse(vocals.add_ddk(vocals.load_subjects(folder), folder), boot=20)
        put("syllable_rate_swallowing_auc", voice["impaired_swallowing"]["ddk_rate"]["auc"], ".2f", "T98")
    return out


# The numbers as published (real data).
PUBLISHED = {
    "km_median_days.nutrition": "455", "km_median_days.niv": "412",
    "c_index.nutrition": "0.80", "c_index.niv": "0.77",
    "auc_180.nutrition": "0.85", "auc_180.niv": "0.83",
    "brier_365.nutrition": "0.166", "brier_365.niv": "0.171",
    "follow_up_c.updated.nutrition": "0.81", "follow_up_c.updated.niv": "0.78",
    "follow_up_c.first_visit_cox.nutrition": "0.71", "follow_up_c.first_visit_cox.niv": "0.70",
    "straight_line_c.nutrition": "0.72", "straight_line_c.niv": "0.69",
    "which_first_auc": "0.80",
    "net_benefit_gain_365.nutrition": "0.047", "net_benefit_gain_365.niv": "0.051",
    "lead_days_median": "120", "warned_pct_at_a_third_false": "57.6",
    "syllable_rate_swallowing_auc": "0.77",
}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["proact", "synth"], default="proact")
    args = ap.parse_args(argv)
    path = ROOT / "data" / "processed" / f"{args.data}_visits.parquet"
    if not path.exists():
        print(f"missing {path.relative_to(ROOT)}: see paper/results/T5.md, or use --data synth")
        return 1
    got = compute(args.data)

    bad = 0
    print(f"\n{'number':40} {'now':>7} {'published':>10}  source")
    for key, (value, source) in got.items():
        if args.data == "synth":
            print(f"{key:40} {value:>7} {'-':>10}  {source} (SYNTHETIC, not compared)")
            continue
        want = PUBLISHED[key]
        stated = want in (ROOT / "paper" / "results" / f"{source}.md").read_text(encoding="utf-8").replace(",", "")
        step = 10.0 ** -len(want.partition(".")[2])  # one unit of the last published digit
        close = abs(float(value) - float(want)) <= 1.01 * step
        note = ("" if value == want and stated else "  <-- not in results file" if value == want
                else "  <-- MISMATCH (last digit)" if close else "  <-- MISMATCH")
        bad += bool(note)
        print(f"{key:40} {value:>7} {want:>10}  {source}{note}")
    skipped = [k for k in PUBLISHED if args.data == "proact" and k not in got]
    if skipped:
        print("not checked (data not on this machine):", ", ".join(skipped))
    print(f"\n{'FAIL' if bad else 'PASS'}: {len(got)} numbers, {bad} mismatch(es)")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
