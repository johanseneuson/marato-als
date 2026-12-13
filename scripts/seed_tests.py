"""Add SYNTHETIC earlier phone tests to the demo patients, so their pages have a history and a trend to show.

    python scripts/seed_tests.py                 # stop the API first, then start it again
    python scripts/seed_tests.py --ids S0001 N001 --n 10
    python scripts/seed_tests.py --export fixtures/phone_tests_synth.json   # bundle for hosted demos, no API needed

Each patient gets N tests spread evenly between their first and last scored visit. The values are invented from the
patient's ALSFRS-R, interpolated between visits (lower score: slower, shorter hold, slower speech), on the same scale as
real tests from the NeckSense phone app, with about 4% test-to-test noise. So their trend matches the disease by
construction: it is no evidence that the test works. Every one is stored and shown as synthetic, and nothing here
reaches the model or the paper. Real tests already stored are kept; earlier synthetic ones are replaced.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from api.links import Links  # noqa: E402
from api.main import load_patients  # noqa: E402

# The patients on the dashboard's demo cards (app/src/home/profiles.ts) with the current synthetic cohort.
CARDS = "S0014 S0008 S0007 S0151 S0083 S0026 S0001 S0002".split()
NOISE = 0.04  # test-to-test noise, relative [assumed]
HOLD_STEP_S = 20.0  # the phone app's hold step lasts 20 s, so a healthy hold reads 20


def interp(days: list[float], values: list[float], day: float) -> float:
    for (d0, v0), (d1, v1) in zip(zip(days, values), zip(days[1:], values[1:])):
        if d0 <= day <= d1:
            return v0 if d1 == d0 else v0 + (v1 - v0) * (day - d0) / (d1 - d0)
    return values[0] if day < days[0] else values[-1]


def reading(total: float, speech: float | None, rng: random.Random) -> dict:
    """One synthetic phone test. total = ALSFRS-R / 48 (0..1); speech = ALSFRS-R item 1 (0..4) or None."""
    def noisy(value: float, digits: int = 2) -> float:
        return round(value * (1 + rng.gauss(0, NOISE)), digits)
    neck = noisy(60 + 150 * total, 1)  # healthy ~210 deg/s on the phone app
    out = {"neck_peak_vel_dps": neck,
           "neck_smoothness": round(-21 + 4 * total + rng.gauss(0, 0.3), 2),  # healthy ~ -17
           "neck_offplane_ratio": noisy(0.6 - 0.35 * total),
           "hold_s": round(min(HOLD_STEP_S, noisy(6 + 15 * total, 1)), 1),
           "turn_peak_vel_dps": noisy(70 + 170 * total, 1),
           "turn_smoothness": round(-21.5 + 4 * total + rng.gauss(0, 0.3), 2),
           "turn_offplane_ratio": noisy(0.55 - 0.3 * total),
           "ddk_rate": None, "ddk_irregularity": None}
    if speech is not None and speech >= 0.5:  # 0 = no useful speech: no voice test
        out["ddk_rate"] = noisy(1.5 + 1.0 * speech)
        out["ddk_irregularity"] = noisy(0.5 - 0.07 * speech)
    return out


def seed(links: Links, patients: dict, ids: list[str], now: datetime, n: int = 10) -> int:
    added = 0
    for pid in ids:
        visits = sorted((v for v in patients.get(pid, []) if v["alsfrs_total"] is not None), key=lambda v: v["visit_day"])
        if not visits:
            print(f"{pid}: no visits with a score, skipped")
            continue
        links.tests[pid] = [t for t in links.tests.get(pid, []) if not t["synthetic"]]  # rerunning replaces them
        days = [v["visit_day"] for v in visits]
        totals = [v["alsfrs_total"] / 48 for v in visits]
        speech_visits = [v for v in visits if v["alsfrs"].get("q1_speech") is not None]
        first, last = days[0], days[-1]
        span = max(last - first, 7 * (n - 1))  # at least weekly tests when the visits are close together
        rng = random.Random(f"{pid}:phone")
        for i in range(n):
            day = last - span + span * i / (n - 1)
            speech = interp([v["visit_day"] for v in speech_visits], [v["alsfrs"]["q1_speech"] for v in speech_visits],
                            day) if speech_visits else None
            when = now - timedelta(days=last - day, hours=3)
            links.add_test(pid, when.isoformat(timespec="seconds"), reading(interp(days, totals, day), speech, rng),
                           synthetic=True)
            added += 1
    return added


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", nargs="+", default=CARDS)
    ap.add_argument("--n", type=int, default=10, help="synthetic tests per patient")
    ap.add_argument("--export", type=Path, help="write the synthetic tests to this JSON (for the app) instead")
    args = ap.parse_args()
    if args.export:  # in memory only: never touches data/, never includes real tests
        links = Links()
        n = seed(links, load_patients(), args.ids, datetime.now(timezone.utc), args.n)
        args.export.write_text(json.dumps(links.tests, indent=1) + "\n", encoding="utf-8")
        print(f"wrote {n} synthetic tests for {len(args.ids)} patients to {args.export}")
        return
    path = ROOT / "data" / "sensor" / "links.json"
    n = seed(Links(path), load_patients(), args.ids, datetime.now(timezone.utc), args.n)
    print(f"added {n} synthetic tests for {len(args.ids)} patients to {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
