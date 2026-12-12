"""Passive daily head-motion monitoring: SYNTHETIC simulator + CUSUM decline detector.

Design and rationale: memory/PASSIVE_MONITORING.md (#34). Everything here is simulated; no real AirPods data exists yet.

Daily aggregates per person (one row per day, NaN = not enough wear that day):
  turn_vel_p90     p90 peak yaw velocity of natural head turns, deg/s          (decline = lower)
  turn_ldlj        median log dimensionless jerk per turn (negative)           (decline = more negative)
  pitch_range_deg  p5-p95 pitch range over worn stationary minutes, deg        (decline = lower)
  upright_frac     fraction of worn minutes with pitch within 15 deg upright   (covariate, not in the alert rule)
  turns_per_h      head turns per worn hour                                    (covariate, not in the alert rule)

Noise model [assumed]: multiplicative log-normal day-to-day variation with coefficient `noise`, half of its variance shared
across features (some days are just low-activity days), plus independent missing days.
Decline [assumed]: after `decline_start`, movement features lose `decline_rate` per week multiplicatively.

Detector: baseline = first BASELINE_DAYS valid days per feature (median, MAD on log scale). One-sided CUSUM on the robust
z-score in the decline direction, S = max(0, S - z - k), alarm when S > h. ALERT when >= 2 of the 3 movement features
alarm within the last WINDOW days. After an alert all sums reset (the person takes the active test).

Run: python -m core.passive            → grid of false alarms / detection delay (prints markdown) + fixture
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BASELINE_DAYS, K, H, WINDOW, NEED = 14, 0.5, 5.0, 7, 2

# name: (baseline value, sign of "decline" on the log scale of |x|)
FEATURES = {
    "turn_vel_p90": (180.0, -1),
    "turn_ldlj": (-8.0, +1),  # |LDLJ| grows when movement gets jerkier
    "pitch_range_deg": (60.0, -1),
}
COVARIATES = {"upright_frac": 0.85, "turns_per_h": 40.0}


def simulate(days=60, noise=0.10, decline_start=None, decline_rate=0.0, p_missing=0.15, seed=0, n=1):
    """n synthetic people × days. Returns dict feature -> array (n, days), NaN on missing days."""
    rng = np.random.default_rng(seed)
    t = np.arange(days)
    weeks = np.clip(t - (decline_start if decline_start is not None else days), 0, None) / 7.0
    factor = (1 - decline_rate) ** weeks  # movement retained
    sd = np.sqrt(np.log1p(noise**2))  # log-normal sd giving coefficient of variation `noise`
    shared = rng.normal(0, sd * np.sqrt(0.5), (n, days))
    missing = rng.random((n, days)) < p_missing
    out = {}
    for name, (base, sign) in FEATURES.items():
        own = rng.normal(0, sd * np.sqrt(0.5), (n, days))
        mag = abs(base) * np.exp(shared + own)
        mag = mag * (factor if sign < 0 else 1 / factor)  # decline: velocity/range shrink, |LDLJ| grows
        x = np.sign(base) * mag
        x[missing] = np.nan
        out[name] = x
    for name, base in COVARIATES.items():
        x = base * np.exp(shared + rng.normal(0, sd * np.sqrt(0.5), (n, days)))
        if name == "upright_frac":
            x = np.clip(x, 0, 1)
        x[missing] = np.nan
        out[name] = x
    return out


def _baseline(logx: np.ndarray):
    """Median and robust SD of the first BASELINE_DAYS valid days, per row. Returns (med, sd, end_day)."""
    n, days = logx.shape
    med, sd, end = np.full(n, np.nan), np.full(n, np.nan), np.full(n, days)
    for i in range(n):
        idx = np.flatnonzero(~np.isnan(logx[i]))[:BASELINE_DAYS]
        if len(idx) < BASELINE_DAYS:
            continue
        v = logx[i, idx]
        med[i] = np.median(v)
        sd[i] = max(1.4826 * np.median(np.abs(v - med[i])), 1e-3)
        end[i] = idx[-1] + 1
    return med, sd, end


def detect(data: dict, k=K, h=H, window=WINDOW, need=NEED):
    """CUSUM per movement feature + the 2-of-3 alert rule. Arrays are (n, days).
    Returns dict with 'cusum' {feature: (n, days)}, 'alert' (n, days) bool, 'baseline_end' (n,)."""
    names = list(FEATURES)
    n, days = data[names[0]].shape
    S = {f: np.zeros((n, days)) for f in names}
    last_alarm = {f: np.full(n, -10**9) for f in names}
    alert = np.zeros((n, days), bool)
    z = {}
    ends = []
    for f in names:
        logx = np.log(np.abs(data[f]))
        med, sd, end = _baseline(logx)
        z[f] = FEATURES[f][1] * -1 * (logx - med[:, None]) / sd[:, None]  # z < 0 means decline
        ends.append(end)
    start = np.max(ends, axis=0)  # monitoring starts when every feature has its baseline
    cur = {f: np.zeros(n) for f in names}
    for d in range(days):
        active = d >= start
        for f in names:
            zd = np.nan_to_num(z[f][:, d], nan=0.0)  # missing day: no evidence, sum unchanged (minus nothing)
            upd = np.maximum(0.0, cur[f] - zd - k)
            upd = np.where(np.isnan(z[f][:, d]), cur[f], upd)
            cur[f] = np.where(active, upd, 0.0)
            S[f][:, d] = cur[f]
            last_alarm[f] = np.where(cur[f] > h, d, last_alarm[f])
        n_alarm = sum((d - last_alarm[f]) < window for f in names)
        fire = active & (n_alarm >= need)
        alert[:, d] = fire
        for f in names:  # reset after an alert: the person takes the active test
            cur[f] = np.where(fire, 0.0, cur[f])
            last_alarm[f] = np.where(fire, -10**9, last_alarm[f])
    return {"cusum": S, "alert": alert, "baseline_end": start}


def false_alarms_per_year(noise, n=500, seed=1, p_missing=0.15, h=H):
    days = 14 * 2 + 365  # enough to finish the baseline even with missing days, then a year
    data = simulate(days, noise, None, 0.0, p_missing, seed, n)
    r = detect(data, h=h)
    counts = [r["alert"][i, r["baseline_end"][i]: r["baseline_end"][i] + 365].sum() for i in range(n)]
    return float(np.mean(counts))


def detection_delay(noise, rate, n=500, seed=2, start=30, horizon=180, p_missing=0.15, h=H):
    """Days from decline start to the first alert after it. Returns (median delay, % detected within horizon)."""
    data = simulate(start + horizon, noise, start, rate, p_missing, seed, n)
    r = detect(data, h=h)
    a = r["alert"][:, start:]
    hit = a.any(axis=1)
    first = np.where(hit, a.argmax(axis=1), np.nan)
    return (float(np.nanmedian(first)) if hit.any() else float("nan")), float(100 * hit.mean())


def grid(noises=(0.10, 0.15, 0.25), rates=(0.01, 0.02, 0.04), n=500, h=H):
    rows = []
    for nz in noises:
        row = {"noise": nz, "false_alarms_per_year": false_alarms_per_year(nz, n, h=h)}
        for rt in rates:
            med, pct = detection_delay(nz, rt, n, h=h)
            row[f"delay_{rt}"] = med
            row[f"detected_{rt}"] = pct
        rows.append(row)
    return rows


def fixture(seed=7, days=60, start=30, rate=0.04, noise=0.10):
    """One synthetic person, 60 days, decline from day 30, with an alert. Searches seeds until an alert happens."""
    for s in range(seed, seed + 200):
        data = simulate(days, noise, start, rate, 0.15, s, 1)
        r = detect(data)
        al = np.flatnonzero(r["alert"][0])
        if len(al) and al[0] > start:
            break
    rnd = lambda v, d=2: None if np.isnan(v) else round(float(v), d)
    out_days = []
    for d in range(days):
        row = {"day": d, **{f: rnd(data[f][0, d]) for f in [*FEATURES, *COVARIATES]}}
        row["cusum"] = {f: round(float(r["cusum"][f][0, d]), 2) for f in FEATURES}
        row["alert"] = bool(r["alert"][0, d])
        out_days.append(row)
    return {
        "synthetic": True,
        "note": "SYNTHETIC simulated daily AirPods head-motion aggregates (core/passive.py). Not real data.",
        "patient_id": "S0001",
        "params": {"seed": s, "noise_cv": noise, "decline_start_day": start, "decline_rate_per_week": rate,
                   "baseline_days": BASELINE_DAYS, "k": K, "h": H, "window_days": WINDOW, "features_needed": NEED},
        "baseline_end_day": int(r["baseline_end"][0]),
        "alert_day": int(al[0]) if len(al) else None,
        "features": [
            {"key": "turn_vel_p90", "label": "Head-turn speed (p90)", "unit": "°/s", "worse": "lower"},
            {"key": "turn_ldlj", "label": "Turn smoothness (LDLJ)", "unit": "", "worse": "lower"},
            {"key": "pitch_range_deg", "label": "Up-down range", "unit": "°", "worse": "lower"},
        ],
        "threshold": H,
        "days": out_days,
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description="Passive monitoring simulation (SYNTHETIC)")
    ap.add_argument("--n", type=int, default=500)
    ap.add_argument("--h", type=float, default=H, help="CUSUM threshold (default 5)")
    ap.add_argument("--fixture", default=str(ROOT / "fixtures" / "passive_example.json"))
    a = ap.parse_args(argv)
    rates = (0.01, 0.02, 0.04)
    print("| day-to-day CV | false alerts / person-year | " + " | ".join(
        f"{int(r*100)}%/wk: median delay d (% detected in 180 d)" for r in rates) + " |")
    print("|---|---|" + "---|" * len(rates))
    for row in grid(rates=rates, n=a.n, h=a.h):
        cells = [f"{row[f'delay_{r}']:.0f} ({row[f'detected_{r}']:.0f}%)" for r in rates]
        print(f"| {row['noise']:.2f} | {row['false_alarms_per_year']:.2f} | " + " | ".join(cells) + " |")
    if a.h != H:
        return
    fx = fixture()
    Path(a.fixture).write_text(json.dumps(fx, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"fixture: {a.fixture} (alert on day {fx['alert_day']}, decline from day 30)")


if __name__ == "__main__":
    main()
