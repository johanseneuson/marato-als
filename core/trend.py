"""Per-patient linear trend over the patient's own phone tests (doctor view, #315).

For each feature, fit a straight line through the patient's REAL phone tests (synthetic seeded tests are never used),
with x = session number (1, 2, ...) and y = the measured value. Theil-Sen slope (median of pairwise slopes, robust to
one bad session) with Sen's 95% confidence interval; an ordinary least-squares slope is kept as a check. The slope is
also given as a % of the fitted value at session 1, so features with different units can be compared.
"No clear change" when the interval crosses 0.

Not a predictive model: no cohort with phone tests and outcomes exists, so this only describes the patient's own
series. Sessions recorded on the same day by healthy volunteers measure noise and acted decline, not disease.

    python -m core.trend                          # every patient with real tests in data/sensor/links.json
    python -m core.trend --ids S0001 S0002        # only these
    python -m core.trend --since 2026-12-13       # only tests received from this date (UTC)

The app (app/src/components/trend.ts) computes the same fit in the browser, line for line.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LINKS = ROOT / "data" / "sensor" / "links.json"

# feature: True when a higher value is better (faster, longer, smoother: smoothness is a negative number, closer to 0
# is smoother). Percentages are only meaningful for positive features.
FEATURES = {
    "neck_peak_vel_dps": True,
    "turn_peak_vel_dps": True,
    "hold_s": True,
    "ddk_rate": True,
    "neck_smoothness": True,
}
PERCENT = {"neck_peak_vel_dps", "turn_peak_vel_dps", "hold_s", "ddk_rate"}
MIN_SESSIONS = 4
RECENT = 4  # tests in the "recent" window for the accelerating flag [assumed]
Z95 = 1.959963984540054


def _median(v: list[float]) -> float:
    s = sorted(v)
    n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def fit(x: list[float], y: list[float]) -> dict | None:
    """Theil-Sen slope with Sen's 95% CI, OLS slope, residual SD. None when fewer than MIN_SESSIONS points."""
    pts = [(a, b) for a, b in zip(x, y) if b is not None and math.isfinite(b)]
    n = len(pts)
    if n < MIN_SESSIONS:
        return None
    slopes = sorted((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0])
                    for i in range(n) for j in range(i + 1, n) if pts[j][0] != pts[i][0])
    m = len(slopes)
    slope = _median(slopes)
    intercept = _median([b - slope * a for a, b in pts])
    # Sen (1968): rank bounds of the pairwise slopes, normal approximation of Kendall's S (no ties in x).
    sigma = math.sqrt(n * (n - 1) * (2 * n + 5) / 18)
    # Same rank bounds as scipy.stats.theilslopes (tests/test_trend.py checks it).
    lo_i = max(int(round((m - Z95 * sigma) / 2)) - 1, 0)
    hi_i = min(int(round((m + Z95 * sigma) / 2)), m - 1)
    lo, hi = slopes[min(lo_i, hi_i)], slopes[max(lo_i, hi_i)]
    xs, ys = [a for a, _ in pts], [b for _, b in pts]
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((a - mx) ** 2 for a in xs)
    ols = sum((a - mx) * (b - my) for a, b in pts) / sxx if sxx else 0.0
    resid = [b - (intercept + slope * a) for a, b in pts]
    resid_sd = math.sqrt(sum(r * r for r in resid) / max(n - 2, 1))
    start = intercept + slope * xs[0]
    return {"n": n, "slope": slope, "lo": lo, "hi": hi, "intercept": intercept, "ols": ols, "resid_sd": resid_sd,
            "start": start, "clear": lo > 0 or hi < 0}


def describe(feature: str, f: dict) -> dict:
    """Add % per session (positive features only) and a direction word for the doctor."""
    out = dict(f)
    if feature in PERCENT and f["start"] > 0:
        out["pct"] = 100 * f["slope"] / f["start"]
        out["pct_lo"] = 100 * f["lo"] / f["start"]
        out["pct_hi"] = 100 * f["hi"] / f["start"]
        out["noise_pct"] = 100 * f["resid_sd"] / f["start"]
    if not f["clear"]:
        out["verdict"] = "no clear change"
    else:
        better = (f["slope"] > 0) == FEATURES[feature]
        out["verdict"] = "improving" if better else "declining"
    return out


def acceleration(x: list[float], y: list[float], higher_is_better: bool = True) -> dict | None:
    """Recent vs earlier slope: the last RECENT tests against all tests before them (both Theil-Sen).
    'accelerating' when the recent slope goes the worse way and lies beyond the earlier fit's 95% bound on that side.
    A heuristic [assumed], not a curve fit: too few tests per patient to tell curve shapes apart. None below 2*RECENT."""
    pts = [(a, b) for a, b in zip(x, y) if b is not None and math.isfinite(b)]
    if len(pts) < 2 * RECENT:
        return None
    early = fit([a for a, _ in pts[:-RECENT]], [b for _, b in pts[:-RECENT]])
    recent = fit([a for a, _ in pts[-RECENT:]], [b for _, b in pts[-RECENT:]])
    worse = (lambda s: s < 0) if higher_is_better else (lambda s: s > 0)
    beyond = recent["slope"] < early["lo"] if higher_is_better else recent["slope"] > early["hi"]
    return {"early": early, "recent": recent, "accelerating": worse(recent["slope"]) and beyond}


def patient_trends(tests: list[dict], since: str | None = None) -> dict:
    real = [t for t in tests if not t.get("synthetic") and (since is None or t["received_at"] >= since)]
    real.sort(key=lambda t: t["received_at"])
    x = list(range(1, len(real) + 1))
    out = {"sessions": len(real), "features": {}}
    for feat in FEATURES:
        y = [(t.get("sensor") or {}).get(feat) for t in real]
        keep = [(a, b) for a, b in zip(x, y) if b is not None]
        f = fit([a for a, _ in keep], [b for _, b in keep])
        if f:
            d = describe(feat, f)
            acc = acceleration([a for a, _ in keep], [b for _, b in keep], FEATURES[feat])
            if acc:
                d["accelerating"] = acc["accelerating"]
                d["early_slope"], d["recent_slope"] = acc["early"]["slope"], acc["recent"]["slope"]
                if "pct" in d:
                    d["early_pct"] = 100 * acc["early"]["slope"] / f["start"]
                    d["recent_pct"] = 100 * acc["recent"]["slope"] / f["start"]
            out["features"][feat] = d
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", nargs="+")
    ap.add_argument("--since", help="only tests received from this ISO date/time (UTC)")
    ap.add_argument("--links", type=Path, default=LINKS)
    args = ap.parse_args()
    data = json.loads(args.links.read_text())
    ids = args.ids or sorted(p for p, ts in data["tests"].items() if any(not t.get("synthetic") for t in ts))
    print("| patient | sessions | feature | slope / session | 95% CI | % per session | 95% CI (%) | noise (% of start) | verdict "
          f"| earlier vs last {RECENT} (% per session) |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for pid in ids:
        r = patient_trends(data["tests"].get(pid, []), args.since)
        if not r["features"]:
            print(f"| {pid} | {r['sessions']} | (fewer than {MIN_SESSIONS} real tests) | | | | | | |")
        for feat, f in r["features"].items():
            pct = f"{f['pct']:+.1f}%" if "pct" in f else "–"
            pci = f"{f['pct_lo']:+.1f} to {f['pct_hi']:+.1f}" if "pct" in f else "–"
            noise = f"{f['noise_pct']:.1f}%" if "noise_pct" in f else "–"
            acc = "–"
            if "accelerating" in f:
                acc = (f"{f['early_pct']:+.1f} vs {f['recent_pct']:+.1f}" if "early_pct" in f
                       else f"{f['early_slope']:+.2f} vs {f['recent_slope']:+.2f}")
                acc += " (accelerating)" if f["accelerating"] else ""
            print(f"| {pid} | {f['n']} | {feat} | {f['slope']:+.2f} | {f['lo']:+.2f} to {f['hi']:+.2f} | {pct} | {pci} "
                  f"| {noise} | {f['verdict']} | {acc} |")


if __name__ == "__main__":
    main()
