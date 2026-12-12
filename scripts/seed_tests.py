"""Add SYNTHETIC earlier phone tests to the demo patients, so their pages have a history to show.

    python scripts/seed_tests.py                 # stop the API first, then start it again
    python scripts/seed_tests.py --ids S0001 N001

The values are invented from each patient's ALSFRS-R scores (worse score, weaker movement and slower speech), so their
trend matches the disease by construction: it is no evidence that the test works. Every one is stored and shown as
synthetic, and nothing here reaches the model or the paper. Real tests already stored are kept.
"""
from __future__ import annotations

import argparse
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
SPEECH_ITEMS = ("q1_speech", "q2_salivation", "q3_swallowing")


def reading(visit: dict, rng: random.Random) -> dict:
    total = visit["alsfrs_total"] / 48
    speech = visit["alsfrs"].get("q1_speech")
    def around(value: float, spread: float, digits: int = 2) -> float:
        return round(value + rng.uniform(-spread, spread), digits)
    neck = around(60 + 100 * total, 6, 1)
    out = {"neck_peak_vel_dps": neck, "neck_smoothness": around(-9 + 3 * total, 0.3),
           "neck_offplane_ratio": around(0.35 - 0.25 * total, 0.02), "hold_s": around(8 + 11 * total, 1, 1),
           "turn_peak_vel_dps": around(0.9 * neck, 5, 1), "turn_smoothness": around(-9.2 + 3 * total, 0.3),
           "turn_offplane_ratio": around(0.4 - 0.25 * total, 0.02), "ddk_rate": None, "ddk_irregularity": None}
    if speech:  # 0 = no useful speech: no voice test
        out["ddk_rate"] = around(1.5 + 1.1 * speech, 0.3)
        out["ddk_irregularity"] = around(0.45 - 0.08 * speech, 0.02)
    # The synthetic cohort already has neck values on some visits (the 3D replay shows them): use the same ones.
    out.update({k: v for k, v in (visit.get("sensor") or {}).items() if k in out and v is not None})
    return out


def seed(links: Links, patients: dict, ids: list[str], now: datetime) -> int:
    added = 0
    for pid in ids:
        visits = sorted((v for v in patients.get(pid, []) if v["alsfrs_total"] is not None), key=lambda v: v["visit_day"])
        if not visits:
            print(f"{pid}: no visits with a score, skipped")
            continue
        links.tests[pid] = [t for t in links.tests.get(pid, []) if not t["synthetic"]]  # rerunning replaces them
        for v in visits[-4:]:
            when = now - timedelta(days=visits[-1]["visit_day"] - v["visit_day"], hours=3)
            links.add_test(pid, when.isoformat(timespec="seconds"), reading(v, random.Random(f"{pid}:{v['visit_day']}")),
                           synthetic=True)
            added += 1
    return added


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", nargs="+", default=CARDS)
    args = ap.parse_args()
    path = ROOT / "data" / "sensor" / "links.json"
    n = seed(Links(path), load_patients(), args.ids, datetime.now(timezone.utc))
    print(f"added {n} synthetic tests for {len(args.ids)} patients to {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
