import numpy as np

from core.vocals import auc, ddk_features, rho


def tone_bursts(rate: float, n: int, sr: int = 8000, jitter: float = 0.0, seed: int = 0) -> np.ndarray:
    """n short 150 Hz bursts at `rate` per second, with optional timing jitter, plus faint noise."""
    rng = np.random.default_rng(seed)
    gap = 1 / rate
    times = 0.3 + np.arange(n) * gap + rng.normal(0, jitter * gap, n)
    x = rng.normal(0, 0.002, int(sr * (times[-1] + 0.6)))
    burst = np.sin(2 * np.pi * 150 * np.arange(int(0.08 * sr)) / sr) * np.hanning(int(0.08 * sr))
    for t in times:
        i = int(t * sr)
        x[i:i + len(burst)] += burst
    return x


def test_ddk_rate_and_regularity():
    f = ddk_features(tone_bursts(3.0, 15), 8000)
    assert f["syllables"] == 15 and abs(f["ddk_rate"] - 3.0) < 0.1 and f["ddk_irregularity"] < 0.05
    slow = ddk_features(tone_bursts(1.5, 10, jitter=0.15), 8000)
    assert abs(slow["ddk_rate"] - 1.5) < 0.2 and slow["ddk_irregularity"] > 0.08


def test_ddk_too_short_is_nan():
    assert np.isnan(ddk_features(tone_bursts(3.0, 2), 8000)["ddk_rate"])


def test_auc_and_rho():
    s = np.arange(20.0)
    assert auc(s, s >= 10) == 1.0 and auc(-s, s >= 10) == 0.0
    assert rho(s, 2 * s) > 0.99 and np.isnan(rho(s[:3], s[:3]))
