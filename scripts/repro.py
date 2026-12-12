"""Re-run the analyses and check every headline number against paper/results/. Writes no figures, models or files.

    python scripts/repro.py                  # real data: PRO-ACT, and VOC-ALS if present (several minutes)
    python scripts/repro.py --data synth     # smoke test that the analyses run; no published numbers to compare

Covers T6, T7, T8, T71, T79, T98, T113, T140 and the newer T166 (fixed landmarks), T167 (Lizio specification), T168
(competing risks), T169 (Q5b tube marker, needs the raw PRO-ACT ALSFRS file), T194 (leakage ablation), T195 (organiser
labels) and T196 (interval censoring and informative dropout). Checks that need raw files that are not on this machine
are skipped and listed, never faked.

Exit code 1 if a number differs from the published one, or a published one is no longer in its results file.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core import (baseline, censoring, competing, decision_curve, eval_order, label_check, landmark_eval, lead_time,  # noqa: E402
                  leakage, lizio, naive_slope, outcomes, q5b_check, vocals)
from core.forecast import Forecaster, evaluate, split_patients  # noqa: E402
from core.landmark import build_landmarks  # noqa: E402

E = ("nutrition", "niv")


def compute(data: str) -> dict[str, tuple[str, str]]:
    """key -> (value in the published format, results file). Every key must be in PUBLISHED, which names the file."""
    out: dict[str, tuple[str, str]] = {}

    def put(key, value, spec, source=None):
        out[key] = (format(value, spec), PUBLISHED[key][1])
        assert source in (None, out[key][1]), f"{key}: PUBLISHED says {out[key][1]}, not {source}"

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

    print("fixed landmarks, current-visit baselines (T166) ...", flush=True)
    fixed = landmark_eval.evaluate(train, test, data, boot=0)
    for e in E:
        for method, name in (("model", "model"), ("latest_cox", "latest_cox"), ("threshold", "threshold")):
            put(f"landmark_c.{e}.{name}", fixed[e]["month_0"][method]["c_index"], ".2f")

    print("Lizio-style specification (T167) ...", flush=True)
    liz = lizio.evaluate(train, test, data, boot=0)
    for month in (0, 6):
        put(f"lizio_auc.month_{month}.lizio", liz[f"month_{month}"]["lizio_refit"]["auc"], ".2f")
        put(f"lizio_auc.month_{month}.ours", liz[f"month_{month}"]["ours"]["auc"], ".2f")

    print("leakage ablation (T194) ...", flush=True)
    leak = leakage.evaluate(train, test, data, boot=0)
    for e in E:
        for variant in ("all", "no_defining"):
            put(f"leakage_c.{e}.{variant}", leak[e]["first_visit"][variant]["c_index"]["value"], ".2f")

    print("organiser labels (T195) ...", flush=True)
    labelled = visits if "alsfrs_version" in visits else visits.assign(alsfrs_version="ALSFRS-R")  # synthetic: revised scale only
    lab = label_check.evaluate(labelled, data, boot=0)
    put("label_days_before.niv", lab["niv"]["timing"]["days_proxy_before_median"], ".0f")
    put("label_days_before.tube", lab["nutrition"]["timing"]["days_proxy_before_median"], ".0f")
    put("label_c_first.niv", lab["niv"]["scores"]["month_0"]["c_index"], ".2f")
    put("label_c_first.tube", lab["nutrition"]["scores"]["month_0"]["c_index"], ".2f")

    deaths_folder = ROOT / "data" / "raw" / "proact"
    deaths = pd.Series(dtype=float) if data == "synth" else competing.load_deaths(deaths_folder)  # synthetic: no deaths
    if data == "synth" or any(deaths_folder.glob("*DEATHDATA*.csv")):
        print("competing risks (T168) ...", flush=True)
        comp = competing.evaluate(train, test, data, deaths, boot=0)["all_visits"]
        put("competing.auc.current", comp["current"]["auc"], ".2f")
        put("competing.auc.competing", comp["competing"]["auc"], ".2f")
        put("competing.p_niv_first_error.current", comp["current"]["p_niv_first"]["decile_error"], ".3f")
        put("competing.p_niv_first_error.competing", comp["competing"]["p_niv_first"]["decile_error"], ".3f")

    print("censoring sensitivity (T196) ...", flush=True)
    cens = censoring.run(visits, data, boot=0, interval=True, deaths=deaths)
    for e in E:
        put(f"censoring.gap_days.{e}", cens["gaps"][e]["median_gap_days"], ".0f")
        iv = cens["interval_censoring"][e]["scored_against_visit_dates"]
        put(f"censoring.midpoint_c.{e}", iv["midpoint"]["c_index"], ".2f")
        put(f"censoring.interval_c.{e}", iv["interval"]["c_index"], ".2f")
        put(f"censoring.refit_risk_365.{e}", cens["dropout"][e]["scored"]["refit_altered_labels"]["predicted"], ".3f")
    put("censoring.dropout_slope.nutrition", cens["dropout"]["nutrition"]["slopes"]["dropout"]["median_slope"], ".2f")
    put("censoring.completer_slope.nutrition", cens["dropout"]["nutrition"]["slopes"]["completer"]["median_slope"], ".2f")

    raw_alsfrs = next((deaths_folder).glob("*ALSFRS*.csv"), None) if data == "proact" else None
    if raw_alsfrs is not None:  # the Q5b tube marker only exists in the raw export
        print("tube marker Q5b (T169) ...", flush=True)
        tubes = q5b_check.tube_days(pd.read_csv(raw_alsfrs, encoding="utf-8-sig", low_memory=False), True)
        tm = q5b_check.timing(outcomes.derive_events(visits), tubes)
        put("q5b.proxy_before_tube_pct", tm["proxy_before_tube_pct"], ".1f")
        put("q5b.days_proxy_before_tube_median", tm["days_proxy_before_tube_median"], ".0f")
        put("q5b.c_index_first_visit", q5b_check.c_index(model, test, tubes, boot=0)["first_visit"]["c_index"], ".2f")

    folder = ROOT / "data" / "raw" / "vocals"
    if data == "proact" and any(folder.glob("*_rhythm*.wav")):  # the recordings, not only the spreadsheet
        print("voice (VOC-ALS) ...", flush=True)
        voice = vocals.analyse(vocals.add_ddk(vocals.load_subjects(folder), folder), boot=20)
        put("syllable_rate_swallowing_auc", voice["impaired_swallowing"]["ddk_rate"]["auc"], ".2f", "T98")
    return out


# The numbers as published (real data): key -> (value, the results file that states it). tests/test_repro.py checks
# that every value is really in its file, so editing a results file without updating this table fails the test.
PUBLISHED = {
    "km_median_days.nutrition": ("455", "T6"), "km_median_days.niv": ("412", "T6"),
    "c_index.nutrition": ("0.80", "T7"), "c_index.niv": ("0.77", "T7"),
    "auc_180.nutrition": ("0.85", "T7"), "auc_180.niv": ("0.83", "T7"),
    "brier_365.nutrition": ("0.166", "T7"), "brier_365.niv": ("0.171", "T7"),
    "follow_up_c.updated.nutrition": ("0.81", "T8"), "follow_up_c.updated.niv": ("0.78", "T8"),
    "follow_up_c.first_visit_cox.nutrition": ("0.71", "T8"), "follow_up_c.first_visit_cox.niv": ("0.70", "T8"),
    "straight_line_c.nutrition": ("0.72", "T140"), "straight_line_c.niv": ("0.69", "T140"),
    "which_first_auc": ("0.80", "T71"),
    "net_benefit_gain_365.nutrition": ("0.047", "T79"), "net_benefit_gain_365.niv": ("0.051", "T79"),
    "lead_days_median": ("120", "T113"), "warned_pct_at_a_third_false": ("57.6", "T113"),
    "syllable_rate_swallowing_auc": ("0.77", "T98"),
    # T166: one row per patient at the first landmark; the model only matches a Cox model on the current visit
    "landmark_c.nutrition.model": ("0.76", "T166"), "landmark_c.nutrition.latest_cox": ("0.77", "T166"),
    "landmark_c.nutrition.threshold": ("0.69", "T166"),
    "landmark_c.niv.model": ("0.74", "T166"), "landmark_c.niv.latest_cox": ("0.74", "T166"),
    "landmark_c.niv.threshold": ("0.61", "T166"),
    # T167: AUC for a nutrition event within 180 days, first visit and 6 months
    "lizio_auc.month_0.lizio": ("0.80", "T167"), "lizio_auc.month_0.ours": ("0.82", "T167"),
    "lizio_auc.month_6.lizio": ("0.80", "T167"), "lizio_auc.month_6.ours": ("0.86", "T167"),
    # T168: competing risks keep the ranking and improve calibration
    "competing.auc.current": ("0.80", "T168"), "competing.auc.competing": ("0.80", "T168"),
    "competing.p_niv_first_error.current": ("0.087", "T168"), "competing.p_niv_first_error.competing": ("0.055", "T168"),
    # T169: the one real tube marker (raw ALSFRS file)
    "q5b.proxy_before_tube_pct": ("77.9", "T169"), "q5b.days_proxy_before_tube_median": ("98", "T169"),
    "q5b.c_index_first_visit": ("0.79", "T169"),
    # T194: first-visit C-index without the event-defining predictors
    "leakage_c.nutrition.all": ("0.76", "T194"), "leakage_c.nutrition.no_defining": ("0.74", "T194"),
    "leakage_c.niv.all": ("0.73", "T194"), "leakage_c.niv.no_defining": ("0.68", "T194"),
    # T195: our proxy against the organisers' labels
    "label_days_before.niv": ("43", "T195"), "label_days_before.tube": ("92", "T195"),
    "label_c_first.niv": ("0.67", "T195"), "label_c_first.tube": ("0.82", "T195"),
    # T196: interval censoring and informative dropout sensitivity
    "censoring.gap_days.nutrition": ("43", "T196"), "censoring.gap_days.niv": ("43", "T196"),
    "censoring.midpoint_c.nutrition": ("0.80", "T196"), "censoring.midpoint_c.niv": ("0.77", "T196"),
    "censoring.interval_c.nutrition": ("0.80", "T196"), "censoring.interval_c.niv": ("0.77", "T196"),
    "censoring.dropout_slope.nutrition": ("-0.98", "T196"), "censoring.completer_slope.nutrition": ("-0.52", "T196"),
    "censoring.refit_risk_365.nutrition": ("0.509", "T196"), "censoring.refit_risk_365.niv": ("0.536", "T196"),
}


def stated(want: str, source: str) -> bool:
    """Is the published value written in its results file? (thousands separators ignored)"""
    return want in (ROOT / "paper" / "results" / f"{source}.md").read_text(encoding="utf-8").replace(",", "")


def verdict(value: str, want: str, source: str) -> str:
    """'' if the number reproduces and is in its results file, else a note saying what is wrong."""
    if value == want:
        return "" if stated(want, source) else "  <-- not in results file"
    step = 10.0 ** -len(want.partition(".")[2])  # one unit of the last published digit
    return "  <-- MISMATCH (last digit)" if abs(float(value) - float(want)) <= 1.01 * step else "  <-- MISMATCH"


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
        want = PUBLISHED[key][0]
        note = verdict(value, want, source)
        bad += bool(note)
        print(f"{key:40} {value:>7} {want:>10}  {source}{note}")
    skipped = [k for k in PUBLISHED if args.data == "proact" and k not in got]
    if skipped:
        print("not checked (data not on this machine):", ", ".join(skipped))
    print(f"\n{'FAIL' if bad else 'PASS'}: {len(got)} numbers, {bad} mismatch(es)")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
