"""SYNTHETIC ALS cohort generator. No real patients; every record has synthetic=True.

Rates are loosely calibrated to published ranges (see paper/results/T4.md, all [unconfirmed]);
the rest are modelling assumptions. Run: python -m core.synth
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from core.schema import ALSFRS_ITEMS, SENSOR_FIELDS, Sensor, Visit

ROOT = Path(__file__).resolve().parent.parent
MONTH = 30.44

P_BULBAR = 0.25
P_MALE = 0.6
# Median progression speed; 1.0 = typical patient. Spread gives slow and fast progressors.
SPEED_SIGMA = 0.55
# Points lost per item per month in a typical patient, by domain.
DOMAIN_RATE = {"bulbar": 0.065, "fine": 0.085, "gross": 0.095}
ONSET_MULT = {
    "bulbar": {"bulbar": 1.9, "fine": 0.7, "gross": 0.65},
    "spinal": {"bulbar": 0.6, "fine": 1.1, "gross": 1.15},
}
ITEM_DOMAIN = ("bulbar",) * 3 + ("fine",) * 3 + ("gross",) * 3
FVC_RATE = 2.2  # % predicted per month, typical patient


def _score(lost: float) -> int:
    return int(np.clip(np.round(4 - lost), 0, 4))


def simulate_patient(pid: str, rng: np.random.Generator) -> list[Visit]:
    onset = "bulbar" if rng.random() < P_BULBAR else "spinal"
    sex = "M" if rng.random() < P_MALE else "F"
    age = int(np.clip(rng.normal(59 if onset == "bulbar" else 55, 11), 25, 85))
    speed = rng.lognormal(0, SPEED_SIGMA)
    first_month = float(np.clip(rng.lognormal(np.log(12), 0.45), 4, 60))  # since onset

    rates = {d: r * ONSET_MULT[onset][d] * speed * rng.lognormal(0, 0.3) for d, r in DOMAIN_RATE.items()}
    # Delay before a domain starts declining: zero-ish for the onset region.
    delays = {d: rng.uniform(0, 14) / speed for d in DOMAIN_RATE}
    for d in (("bulbar",) if onset == "bulbar" else ("fine", "gross")):
        delays[d] *= 0.15
    item_offset = rng.normal(0, 0.35, size=9)

    fvc0 = rng.normal(101, 12)  # at onset
    fvc_rate = FVC_RATE * speed * rng.lognormal(0, 0.45) * 0.8
    fvc_delay = rng.uniform(0, 14) / speed
    orthopnea_tol = rng.normal(0, 8)

    height = rng.normal(1.75 if sex == "M" else 1.62, 0.07)
    weight_onset = rng.normal(26, 3.5) * height**2
    metabolic_loss = max(0.0, rng.normal(0.25, 0.3)) * speed  # % body weight per month
    dysphagia_loss = rng.lognormal(np.log(1.0), 0.4)

    plateau_start = first_month + rng.uniform(0, 24)
    plateau_len = rng.uniform(3, 9) if rng.random() < 0.25 else 0.0

    visits: list[Visit] = []
    baseline_weight = None
    weight = weight_onset
    bulbar_lost = 0.0
    month, prev_month = first_month, 0.0
    for i in range(14):
        # Progression time stands still during a plateau.
        t = month - float(np.clip(month - plateau_start, 0, plateau_len))
        lost = {d: rates[d] * max(0.0, t - delays[d]) for d in rates}
        items = [_score(lost[ITEM_DOMAIN[k]] + item_offset[k] + rng.normal(0, 0.2)) for k in range(9)]

        fvc_true = float(np.clip(fvc0 - fvc_rate * max(0.0, t - fvc_delay), 10, 130))
        felt = fvc_true + orthopnea_tol + rng.normal(0, 4)
        items += [
            _score((85 - felt) / 15),  # dyspnea
            _score((65 - felt) / 12),  # orthopnea
            _score((48 - felt) / 10),  # respiratory insufficiency
        ]

        dysphagia = max(0.0, lost["bulbar"] - 0.8)
        monthly_pct = metabolic_loss * min(1.0, t / 12) + dysphagia_loss * min(dysphagia, 2.0)
        weight = max(35.0, weight * (1 - monthly_pct / 100) ** (month - prev_month))
        measured_weight = round(float(weight + rng.normal(0, 0.7)), 1)
        if baseline_weight is None:
            baseline_weight = measured_weight

        fvc = None if i and rng.random() < 0.08 else round(float(np.clip(fvc_true + rng.normal(0, 4), 8, 140)), 1)
        visits.append(Visit(
            patient_id=pid, synthetic=True,
            visit_day=0 if i == 0 else int(round((month - first_month) * MONTH)),
            alsfrs=dict(zip(ALSFRS_ITEMS, items)), alsfrs_total=sum(items),
            weight_kg=None if i and rng.random() < 0.05 else measured_weight,
            weight_baseline_kg=baseline_weight, fvc_pct_pred=fvc, onset=onset, age=age, sex=sex,
            days_since_onset=int(round(month * MONTH)), sensor=None,
        ))

        prev_month, month = month, month + float(np.clip(rng.normal(3, 0.4), 2, 4.5))
        # Death rises as breathing fails; dropout is unrelated to disease state.
        p_death = 1 - np.exp(-(month - prev_month) * (0.003 * speed + 0.12 * max(0.0, (50 - fvc_true) / 50)))
        if rng.random() < p_death or rng.random() < 0.07:
            break
    return visits


def generate(n_patients: int = 2000, seed: int = 2026) -> list[Visit]:
    rng = np.random.default_rng(seed)
    return [v for i in range(n_patients) for v in simulate_patient(f"S{i + 1:04d}", rng)]


def to_frame(visits: list[Visit]) -> pd.DataFrame:
    """One row per visit; ALSFRS-R items and sensor fields are flat columns named as in the contract."""
    rows = []
    for v in visits:
        d = v.to_dict()
        alsfrs, sensor = d.pop("alsfrs"), d.pop("sensor") or {}
        rows.append({**d, **alsfrs, **{f: sensor.get(f) for f in SENSOR_FIELDS}})
    df = pd.DataFrame(rows)
    return df.astype({f: "float64" for f in SENSOR_FIELDS})


def load_visits(path: Path) -> list[Visit]:
    df = pd.read_parquet(path).astype(object)
    out = []
    for r in df.where(df.notna(), None).to_dict("records"):
        alsfrs = {k: r.pop(k) for k in ALSFRS_ITEMS}
        sensor = {k: r.pop(k) for k in SENSOR_FIELDS}
        has_sensor = any(x is not None for x in sensor.values())
        out.append(Visit(**r, alsfrs=alsfrs, sensor=Sensor(**sensor) if has_sensor else None))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--patients", type=int, default=2000)
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    visits = generate(args.patients, args.seed)
    out = ROOT / "data" / "processed" / "synth_visits.parquet"
    out.parent.mkdir(parents=True, exist_ok=True)
    to_frame(visits).to_parquet(out, index=False)

    small: dict[str, list] = {}
    for v in generate(20, args.seed):
        small.setdefault(v.patient_id, []).append(v.to_dict())
    fixture = {"synthetic": True, "patients": [{"patient_id": p, "visits": vs} for p, vs in small.items()]}
    (ROOT / "fixtures" / "synth_small.json").write_text(json.dumps(fixture, separators=(",", ":")) + "\n")
    print(f"SYNTHETIC: {args.patients} patients, {len(visits)} visits -> {out}")


if __name__ == "__main__":
    main()
