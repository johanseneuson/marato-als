"""Voice AI on VOC-ALS (real data, exploratory): self-supervised speech embeddings vs our hand-made syllable features.

core.vocals measures syllable rate and irregularity from the /pa/ /ta/ /ka/ recordings with a hand-written peak detector. Here a
self-supervised speech model (HuBERT base, trained on 960 h of unlabelled LibriSpeech; or wav2vec 2.0 base) turns the
same recordings into a 768-number embedding per subject: one transformer layer, averaged over time and over the three
syllable files. Nothing in the speech model is trained on ALS; only a small classifier on top is.

Classifiers (scikit-learn, fitted inside each training fold only):
  hand_ddk   syllable rate + irregularity (core.vocals)         -> standardise -> logistic regression
  hand_all   + the dataset's Praat vowel values (HNR, jitter, shimmer, F0 SD)
  ssl        speech-model embedding -> standardise -> PCA (16) -> logistic regression (C = 0.1)
  ssl_ddk    embedding PCA + syllable features

Tasks: ALS vs healthy control (all subjects); impaired swallowing (ALSFRS-R swallowing item <= 3) within ALS.
Each subject is one row, so subject-level 5-fold CV (stratified, repeated 10 times) never puts one speaker in train and
test at once. Reported: AUC of the out-of-fold probability (averaged over repeats), 95% CI from 1,000 subject
bootstraps of those probabilities. Unlike an earlier max(AUC, 1 - AUC), the direction is learnt in the training folds.

    pip install -r requirements-ml.txt            (torch, torchaudio, scikit-learn)
    python -m core.voice_ssl [--dir data/raw/vocals] [--model hubert|wav2vec2] [--layer 6]

The first run downloads the speech model weights from pytorch.org (about 360 MB) and caches embeddings in
data/models/voice_ssl_<model>_l<layer>.npz (git-ignored). Prior work: Stegmann et al. 2020 (npj Digit Med,
doi:10.1038/s41746-020-00335-x), TaghiBeyglou et al. 2026 (arXiv:2607.25284, HuBERT embeddings for ALS on the SAND set).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd

from core.vocals import SYLLABLES, add_ddk, auc, load_subjects, read_wav

ROOT = Path(__file__).resolve().parent.parent
SR = 16000
HAND_DDK = ["ddk_rate", "ddk_irregularity"]
HAND_ALL = HAND_DDK + ["hnr", "jitter", "shimmer", "f0_sd"]
Encoder = Callable[[np.ndarray], np.ndarray]  # 16 kHz mono signal -> (frames, dims)


def speech_encoder(name: str = "hubert", layer: int = 6) -> Encoder:
    """Frozen self-supervised speech model from torchaudio; returns the hidden states of one transformer layer."""
    import torch
    import torchaudio
    bundle = {"hubert": torchaudio.pipelines.HUBERT_BASE, "wav2vec2": torchaudio.pipelines.WAV2VEC2_BASE}[name]
    model = bundle.get_model().eval()

    def encode(x: np.ndarray) -> np.ndarray:
        with torch.inference_mode():
            feats, _ = model.extract_features(torch.tensor(x, dtype=torch.float32)[None], num_layers=layer)
        return feats[layer - 1][0].numpy()
    return encode


def to_16k(x: np.ndarray, sr: int) -> np.ndarray:
    from scipy.signal import resample_poly
    if sr == SR:
        return x
    g = np.gcd(sr, SR)
    return resample_poly(x, SR // g, sr // g)


def embed_subjects(folder: Path, ids, encode: Encoder) -> pd.DataFrame:
    """One row per subject with any syllable recording: time-mean of the layer, then mean over /pa ta ka/."""
    rows = {}
    for sid in ids:
        per = []
        for s in SYLLABLES:
            p = folder / f"{sid}_rhythm{s}.wav"
            if p.exists():
                x, sr = read_wav(p)
                per.append(encode(to_16k(x, sr)).mean(axis=0))
        if per:
            rows[sid] = np.mean(per, axis=0)
    return pd.DataFrame.from_dict(rows, orient="index").add_prefix("e")


def _pipe(kind: str, n_emb: int):
    from sklearn.compose import ColumnTransformer
    from sklearn.decomposition import PCA
    from sklearn.impute import SimpleImputer
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    lr = LogisticRegression(C=0.1 if kind.startswith("ssl") else 1.0, max_iter=2000)
    hand = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
    if kind in ("hand_ddk", "hand_all"):
        return make_pipeline(ColumnTransformer([("hand", hand, HAND_DDK if kind == "hand_ddk" else HAND_ALL)]), lr)
    emb = make_pipeline(StandardScaler(), PCA(n_components=min(16, n_emb), random_state=0))
    emb_cols = [f"e{i}" for i in range(n_emb)]
    parts = [("emb", emb, emb_cols)] + ([("hand", hand, HAND_DDK)] if kind == "ssl_ddk" else [])
    return make_pipeline(ColumnTransformer(parts), lr)


def oof_scores(x: pd.DataFrame, y: np.ndarray, kind: str, n_emb: int, repeats: int = 10, seed: int = 0) -> np.ndarray:
    """Out-of-fold P(label), averaged over repeated stratified 5-fold CV (one subject = one row)."""
    from sklearn.model_selection import RepeatedStratifiedKFold
    folds = min(5, int(min(y.sum(), (~y).sum())))
    score, count = np.zeros(len(y)), np.zeros(len(y))
    for tr, te in RepeatedStratifiedKFold(n_splits=folds, n_repeats=repeats, random_state=seed).split(x, y):
        m = _pipe(kind, n_emb).fit(x.iloc[tr], y[tr])
        score[te] += m.predict_proba(x.iloc[te])[:, 1]
        count[te] += 1
    return score / count


def boot_auc(s: np.ndarray, y: np.ndarray, boot: int, seed: int = 0) -> list[float]:
    rng = np.random.default_rng(seed)
    vals = [auc(s[k], y[k]) for k in (rng.integers(0, len(y), len(y)) for _ in range(boot))]
    return [float(np.nanpercentile(vals, 2.5)), float(np.nanpercentile(vals, 97.5))]


def analyse(df: pd.DataFrame, emb: pd.DataFrame, boot: int = 1000, repeats: int = 10) -> dict:
    """df: VOC-ALS table with group, swallowing and hand features; emb: one embedding row per subject."""
    data = df.join(emb, how="inner")
    n_emb = emb.shape[1]
    tasks = {"als_vs_healthy": (data, (data.group == "ALS").to_numpy()),
             "impaired_swallowing_in_als": (als := data[(data.group == "ALS") & data.swallowing.notna()],
                                            (als.swallowing <= 3).to_numpy())}
    out: dict = {"subjects_with_audio": int(len(data)), "embedding_dims": int(n_emb), "cv": f"5-fold x {repeats}"}
    for task, (d, y) in tasks.items():
        r = {"n": int(len(y)), "positives": int(y.sum())}
        scores = {}
        for kind in ("hand_ddk", "hand_all", "ssl", "ssl_ddk"):
            s = scores[kind] = oof_scores(d, y, kind, n_emb, repeats)
            r[kind] = {"auc": auc(s, y), "ci95": boot_auc(s, y, boot)}
        rng = np.random.default_rng(1)  # paired: same resampled subjects for both scores
        gaps = [auc(scores["ssl"][k], y[k]) - auc(scores["hand_ddk"][k], y[k])
                for k in (rng.integers(0, len(y), len(y)) for _ in range(boot))]
        r["gap_ssl_minus_hand_ddk"] = {"auc": r["ssl"]["auc"] - r["hand_ddk"]["auc"],
                                       "ci95": [float(np.nanpercentile(gaps, 2.5)), float(np.nanpercentile(gaps, 97.5))]}
        out[task] = r
    return out


def table(res: dict) -> str:
    lines = ["| task | n (positives) | syllable features | + vowel features | speech-model embedding | embedding + syllables "
             "| embedding minus syllables |", "|---|---|---|---|---|---|---|"]
    for task in ("als_vs_healthy", "impaired_swallowing_in_als"):
        r = res[task]
        cells = [f"{r[k]['auc']:.2f} ({r[k]['ci95'][0]:.2f}-{r[k]['ci95'][1]:.2f})"
                 for k in ("hand_ddk", "hand_all", "ssl", "ssl_ddk")]
        g = r["gap_ssl_minus_hand_ddk"]
        cells.append(f"{g['auc']:+.2f} ({g['ci95'][0]:+.2f} to {g['ci95'][1]:+.2f})")
        lines.append(f"| {task} | {r['n']} ({r['positives']}) | " + " | ".join(cells) + " |")
    return "\n".join(lines)


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dir", default=str(ROOT / "data" / "raw" / "vocals"))
    ap.add_argument("--model", choices=["hubert", "wav2vec2"], default="hubert")
    ap.add_argument("--layer", type=int, default=6)
    ap.add_argument("--boot", type=int, default=1000)
    a = ap.parse_args(argv)
    folder = Path(a.dir)
    df = add_ddk(load_subjects(folder), folder)
    cache = ROOT / "data" / "models" / f"voice_ssl_{a.model}_l{a.layer}.npz"
    if cache.exists():
        z = np.load(cache, allow_pickle=True)
        emb = pd.DataFrame(z["x"], index=z["ids"]).add_prefix("e")
    else:
        emb = embed_subjects(folder, df.index, speech_encoder(a.model, a.layer))
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez(cache, x=emb.to_numpy(), ids=emb.index.to_numpy())
    res = analyse(df, emb, a.boot) | {"model": a.model, "layer": a.layer}
    out = ROOT / "data" / "models" / f"voice_ssl_{a.model}_l{a.layer}.json"
    out.write_text(json.dumps(res, indent=1))
    print(table(res))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
