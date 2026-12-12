import numpy as np

from core.decision_curve import event_share, net_benefit, useful_range


def cohort(n=2000, seed=0):
    rng = np.random.default_rng(seed)
    risk = rng.uniform(0, 0.6, n)
    event_by_tau = rng.random(n) < risk  # risk is perfectly calibrated
    time = np.where(event_by_tau, rng.uniform(1, 365, n), rng.uniform(366, 900, n))
    return time, np.ones(n, bool), risk


def test_event_share_without_censoring_is_a_plain_share():
    t = np.array([10.0, 50, 400, 500])
    assert abs(event_share(t, np.ones(4, bool), 365) - 0.5) < 1e-9


def test_treat_all_and_none():
    t, e, risk = cohort()
    c = net_benefit(t, e, risk, 365, np.array([0.05, 0.25]))
    p = c["event_share"]
    assert abs(c["everyone"][1] - (p - (1 - p) * 0.25 / 0.75)) < 1e-9
    assert c["none"] == [0.0, 0.0]
    # at a threshold below every risk the model flags everyone, so it equals "act for everyone"
    low = net_benefit(t, e, np.full(len(t), 0.9), 365, np.array([0.25]))
    assert abs(low["model"][0] - low["everyone"][0]) < 1e-9


def test_calibrated_model_beats_defaults_in_the_middle():
    t, e, risk = cohort()
    c = net_benefit(t, e, risk, 365)
    k = c["thresholds"].index(0.25)
    assert c["model"][k] > max(c["everyone"][k], 0)
    ranges = useful_range(c)
    assert any(lo <= 0.25 <= hi for lo, hi in ranges)


def test_uninformative_model_has_no_useful_range():
    t, e, _ = cohort()
    c = net_benefit(t, e, np.full(len(t), 0.3), 365)
    assert useful_range(c) == []
