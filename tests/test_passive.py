import numpy as np
import pytest

from core.passive import BASELINE_DAYS, FEATURES, detect, detection_delay, false_alarms_per_year, fixture, simulate


def test_simulate_shapes_missing_and_signs():
    d = simulate(days=100, noise=0.1, p_missing=0.2, seed=0, n=50)
    assert d["turn_vel_p90"].shape == (50, 100)
    miss = np.isnan(d["turn_vel_p90"]).mean()
    assert 0.15 < miss < 0.25
    assert np.nanmax(d["turn_ldlj"]) < 0 < np.nanmin(d["turn_vel_p90"])
    # missing days are shared across features (the AirPods were not worn)
    assert (np.isnan(d["turn_vel_p90"]) == np.isnan(d["pitch_range_deg"])).all()


def test_decline_lowers_velocity_and_worsens_smoothness():
    d = simulate(days=200, noise=0.05, decline_start=50, decline_rate=0.04, p_missing=0, seed=1, n=20)
    early, late = slice(0, 40), slice(160, 200)
    assert np.nanmean(d["turn_vel_p90"][:, late]) < 0.6 * np.nanmean(d["turn_vel_p90"][:, early])
    assert np.nanmean(d["turn_ldlj"][:, late]) < np.nanmean(d["turn_ldlj"][:, early])  # more negative


def test_no_alert_during_baseline_and_cusum_nonnegative():
    d = simulate(days=80, noise=0.15, seed=3, n=30)
    r = detect(d)
    assert (r["baseline_end"] >= BASELINE_DAYS).all()
    for i in range(30):
        assert not r["alert"][i, : r["baseline_end"][i]].any()
    for f in FEATURES:
        assert (r["cusum"][f] >= 0).all()


def test_strong_decline_detected_and_false_alarms_rare():
    med, pct = detection_delay(noise=0.10, rate=0.04, n=100)
    assert pct >= 95 and med < 40
    assert false_alarms_per_year(noise=0.10, n=100, h=8) < 1.5


def test_fixture_contract():
    fx = fixture()
    assert fx["synthetic"] is True and len(fx["days"]) == 60
    assert fx["alert_day"] is not None and fx["alert_day"] > fx["params"]["decline_start_day"]
    assert {f["key"] for f in fx["features"]} == set(FEATURES)
    assert set(fx["days"][0]["cusum"]) == set(FEATURES)
