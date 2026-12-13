import random

import pytest

from core.trend import fit, patient_trends


def test_recovers_known_slope():
    rng = random.Random(1)
    x = list(range(1, 9))
    y = [150 - 4 * i + rng.gauss(0, 2) for i in x]
    f = fit(x, y)
    assert f["slope"] == pytest.approx(-4, abs=1)
    assert f["hi"] < 0 and f["clear"]


def test_flat_noisy_series_is_no_clear_change():
    rng = random.Random(2)
    x = list(range(1, 9))
    y = [150 + rng.gauss(0, 8) for _ in x]
    f = fit(x, y)
    assert f["lo"] < 0 < f["hi"] and not f["clear"]


def test_matches_scipy_theilslopes():
    scipy = pytest.importorskip("scipy.stats")
    rng = random.Random(3)
    x = list(range(1, 11))
    y = [100 - 2 * i + rng.gauss(0, 5) for i in x]
    f = fit(x, y)
    ref = scipy.theilslopes(y, x, 0.95)
    assert f["slope"] == pytest.approx(ref[0])
    assert sorted([f["lo"], f["hi"]]) == pytest.approx(sorted([ref[2], ref[3]]))


def test_one_outlier_does_not_flip_the_trend():
    x = list(range(1, 9))
    y = [150, 146, 142, 138, 134, 300, 126, 122]  # one bad session
    assert fit(x, y)["slope"] == pytest.approx(-4)


def test_too_few_sessions():
    assert fit([1, 2, 3], [1.0, 2.0, 3.0]) is None


def test_patient_trends_ignores_synthetic_and_reports_percent():
    tests = [{"received_at": f"2026-01-0{i}", "synthetic": True, "sensor": {"neck_peak_vel_dps": 999.0}} for i in range(1, 5)]
    tests += [{"received_at": f"2026-12-13T10:0{i}", "synthetic": False,
               "sensor": {"neck_peak_vel_dps": 200.0 - 10 * i, "ddk_rate": None}} for i in range(6)]
    r = patient_trends(tests)
    assert r["sessions"] == 6
    neck = r["features"]["neck_peak_vel_dps"]
    assert neck["slope"] == pytest.approx(-10)
    assert neck["pct"] == pytest.approx(-100 * 10 / 200)
    assert neck["verdict"] == "declining"
    assert "ddk_rate" not in r["features"]


def test_steady_decline_is_not_accelerating():
    from core.trend import acceleration
    x = list(range(1, 11))
    y = [150 - 4 * i + (1 if i % 2 else -1) for i in x]
    assert acceleration(x, y)["accelerating"] is False


def test_decline_that_steepens_is_accelerating():
    from core.trend import acceleration
    x = list(range(1, 11))
    y = [150 - 2 * i if i <= 6 else 138 - 10 * (i - 6) for i in x]
    a = acceleration(x, y)
    assert a["accelerating"] is True
    assert a["recent"]["slope"] == pytest.approx(-10)


def test_acceleration_needs_eight_tests():
    from core.trend import acceleration
    assert acceleration(list(range(1, 8)), [float(v) for v in range(7)]) is None


def test_accelerating_false_alarm_rate_on_steady_decline():
    from core.trend import acceleration
    hits = 0
    for s in range(300):
        r = random.Random(s)
        x = list(range(1, 11))
        hits += acceleration(x, [150 - 4 * i + r.gauss(0, 4) for i in x])["accelerating"]
    assert hits / 300 < 0.10
