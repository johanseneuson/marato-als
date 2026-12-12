"""Voice AI (#254) on synthetic audio with a stub encoder: no model download, no patient data."""
import importlib.util
import wave

import numpy as np
import pandas as pd
import pytest

pytestmark = pytest.mark.skipif(importlib.util.find_spec("sklearn") is None,
                                reason="optional ML dependencies (requirements-ml.txt) not installed")


def _wav(path, rate_hz, sr=8000, seconds=3.0, seed=0):
    t = np.arange(int(sr * seconds)) / sr
    rng = np.random.default_rng(seed)
    x = (0.5 + 0.5 * np.sin(2 * np.pi * rate_hz * t)) ** 4 * np.sin(2 * np.pi * 220 * t) + 0.01 * rng.normal(size=t.size)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(sr)
        w.writeframes((x / np.abs(x).max() * 30000).astype(np.int16).tobytes())


def stub_encoder(x):
    """Stands in for HuBERT: 50 frames/s of 8 numbers (frame energy and its spread)."""
    hop = 320
    f = x[: len(x) // hop * hop].reshape(-1, hop)
    e = np.log((f ** 2).mean(1) + 1e-6)
    return np.stack([e, np.abs(np.diff(e, prepend=e[0]))] * 4, 1)


def test_embed_and_analyse(tmp_path):
    from core.voice_ssl import analyse, embed_subjects, table
    rng = np.random.default_rng(1)
    rows = []
    for i in range(40):
        als = i < 24
        rate = rng.normal(4.5 if als else 6.5, 0.5)
        for s in ("PA", "TA", "KA"):
            _wav(tmp_path / f"S{i}_rhythm{s}.wav", rate, seed=i)
        rows.append({"group": "ALS" if als else "HC", "swallowing": (rng.integers(2, 5) if als else np.nan),
                     "ddk_rate": rate, "ddk_irregularity": rng.random(), "hnr": rng.normal(), "jitter": rng.random(),
                     "shimmer": rng.random(), "f0_sd": rng.random()})
    df = pd.DataFrame(rows, index=[f"S{i}" for i in range(40)])
    emb = embed_subjects(tmp_path, df.index, stub_encoder)
    assert emb.shape == (40, 8)
    res = analyse(df, emb, boot=50, repeats=2)
    r = res["als_vs_healthy"]
    assert r["n"] == 40 and r["positives"] == 24
    assert r["hand_ddk"]["auc"] > 0.9  # the rate separates the groups by construction
    for k in ("hand_ddk", "hand_all", "ssl", "ssl_ddk"):
        assert 0 <= r[k]["auc"] <= 1 and r[k]["ci95"][0] <= r[k]["ci95"][1]
    gap = r["gap_ssl_minus_hand_ddk"]
    assert np.isclose(gap["auc"], r["ssl"]["auc"] - r["hand_ddk"]["auc"])
    assert gap["ci95"][0] <= gap["ci95"][1]
    txt = table(res)
    assert "speech-model embedding" in txt and "embedding minus syllables" in txt


def test_resample_to_16k():
    from core.voice_ssl import to_16k
    assert len(to_16k(np.zeros(8000), 8000)) == 16000
