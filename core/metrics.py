"""Survival metrics and the patient split shared by every model (numpy only).

Definitions match the dynamic model (core.forecast): patient-level 80/20 split with seed 2026, Harrell C-index,
cumulative/dynamic IPCW AUC and IPCW Brier score at a horizon, integrated Brier over 30-730 days. Censoring weights
come from a Kaplan-Meier fit of the censoring distribution on the evaluated rows, floored at 0.05.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

SEED = 2026
TEST_SHARE = 0.2
HORIZONS = (180, 365)
IBS_GRID = np.arange(30, 731, 30.0)
G_FLOOR = 0.05


def split_patients(lm: pd.DataFrame, seed: int = SEED, test_share: float = TEST_SHARE):
    """Train/test landmark rows; every visit of a patient lands on the same side."""
    ids = np.sort(lm.patient_id.unique())
    held = set(np.random.default_rng(seed).choice(ids, int(len(ids) * test_share), replace=False))
    mask = lm.patient_id.isin(held)
    return lm[~mask].reset_index(drop=True), lm[mask].reset_index(drop=True)


class KaplanMeier:
    """Right-continuous step function S(t); S = 1 before the first event, last value after the last time."""

    def __init__(self, time, event):
        t, d = np.asarray(time, float), np.asarray(event, bool)
        self.times = np.unique(t[d])
        at_risk = (t[None, :] >= self.times[:, None]).sum(axis=1)
        deaths = ((t[None, :] == self.times[:, None]) & d[None, :]).sum(axis=1)
        self.surv = np.cumprod(1 - deaths / np.maximum(at_risk, 1))

    def __call__(self, t) -> np.ndarray:
        idx = np.searchsorted(self.times, np.asarray(t, float), side="right")
        return np.concatenate([[1.0], self.surv])[idx]


def censoring_survival(time, event):
    """G(t) = P(not censored by t), the inverse-probability weights for Brier and AUC."""
    km = KaplanMeier(time, ~np.asarray(event, bool))
    return lambda t: np.maximum(km(t), G_FLOOR)


def concordance(time, predicted_survival, event, chunk: int = 2000) -> float:
    """Harrell's C: among comparable pairs (the earlier time is an event), the share where the earlier one had the
    lower predicted survival. Ties in prediction count one half."""
    t = np.asarray(time, float)
    s = np.asarray(predicted_survival, float)
    d = np.asarray(event, bool)
    num = den = 0.0
    cases = np.flatnonzero(d)
    for start in range(0, len(cases), chunk):
        i = cases[start:start + chunk]
        comparable = t[None, :] > t[i, None]
        den += comparable.sum()
        num += (comparable & (s[None, :] > s[i, None])).sum() + 0.5 * (comparable & (s[None, :] == s[i, None])).sum()
    return float(num / den) if den else float("nan")


def brier(time, event, risk, tau: float, g) -> float:
    """IPCW Brier score at horizon tau; risk = predicted P(event by tau)."""
    t, d, r = np.asarray(time, float), np.asarray(event, bool), np.asarray(risk, float)
    case, control = d & (t <= tau), t > tau
    return float((case * (1 - r) ** 2 / g(t) + control * r ** 2 / g(np.full(len(t), tau))).mean())


def auc(time, event, risk, tau: float, g) -> float:
    """Cumulative/dynamic IPCW AUC at horizon tau."""
    t, d, r = np.asarray(time, float), np.asarray(event, bool), np.asarray(risk, float)
    case, control = d & (t <= tau), t > tau
    if not case.any() or not control.any():
        return float("nan")
    others = np.sort(r[control])
    below = (np.searchsorted(others, r[case], "left") + np.searchsorted(others, r[case], "right")) / 2
    w = 1 / g(t[case])
    return float((w * below / len(others)).sum() / w.sum())


def integrated_brier(time, event, risk_curve, grid, g) -> float:
    """Brier averaged over grid (trapezoid); risk_curve[:, k] = predicted P(event by grid[k])."""
    scores = [brier(time, event, risk_curve[:, k], tau, g) for k, tau in enumerate(grid)]
    return float(np.trapezoid(scores, grid) / (grid[-1] - grid[0]))


def evaluate_survival(time, event, survival_fn, reference: KaplanMeier | None = None) -> dict:
    """All metrics for one outcome. survival_fn(times) -> array (n_rows, len(times)) of P(event-free at t)."""
    t, d = np.asarray(time, float), np.asarray(event, bool)
    g = censoring_survival(t, d)
    s = survival_fn(np.array(HORIZONS, float))
    out = {"rows": int(len(t)), "c_index": concordance(t, s[:, -1], d)}
    for k, tau in enumerate(HORIZONS):
        out[f"auc_{tau}"] = auc(t, d, 1 - s[:, k], tau, g)
        out[f"brier_{tau}"] = brier(t, d, 1 - s[:, k], tau, g)
        if reference is not None:
            out[f"brier_reference_{tau}"] = brier(t, d, np.full(len(t), 1 - reference(tau)), tau, g)
    out["integrated_brier_30_730"] = integrated_brier(t, d, 1 - survival_fn(IBS_GRID), IBS_GRID, g)
    return out
