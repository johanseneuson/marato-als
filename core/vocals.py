"""VOC-ALS (real data, exploratory): does voice track bulbar decline and swallowing?

Data: the VOC-ALS sample from the organisers (Naples ALS Centre; 153 people: 102 ALS, 51 healthy controls; 8 kHz
recordings of five sustained vowels and fast /pa/ /ta/ /ka/ repetition). Unzip the organisers' zip into
data/raw/vocals/ (git-ignored). Only aggregates leave this module.

Features per subject:
- Sustained vowels: HNR, local jitter, local shimmer and F0 SD, averaged over /a e i o u/. These are the Praat values
  that ship in VOC-ALS.xlsx (computed by the dataset authors).
- Syllable repetition (diadochokinesis), computed here from the wav files: syllable rate (syllables/s) and
  irregularity (coefficient of variation of inter-syllable intervals), averaged over /pa/ /ta/ /ka/.

Analyses: ALS vs healthy AUC per feature; within ALS, Spearman correlation with ALSFRS-R speech, swallowing and the
bulbar items (speech + salivation + swallowing), head-muscle MRC and FVC%; AUC for impaired swallowing (item <= 3).
95% CIs from 1,000 subject bootstraps.

Run:  python -m core.vocals [--dir data/raw/vocals] [--boot 1000]
"""
from __future__ import annotations

import argparse
import json
import wave
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.signal import find_peaks
from scipy.stats import spearmanr

ROOT = Path(__file__).resolve().parent.parent
VOWELS = ("A", "E", "I", "O", "U")
SYLLABLES = ("PA", "TA", "KA")
PRAAT = {"hnr": "HNR", "jitter": "localJitter", "shimmer": "localShimmer", "f0_sd": "stdevF0Hz"}
CLINICAL = {"speech": "ALSFRS-R_SpeechSubscore", "salivation": "ALSFRS-R_SalivationSubscore",
            "swallowing": "ALSFRS-R_SwallowingSubscore", "alsfrs_total": "ALSFRS-R_TotalScore",
            "mrc_head": "MRC_HeadMuscles", "fvc_pct": "FVC% ", "onset": "OnsetRegion", "group": "Category"}
FEATURES = ("hnr", "jitter", "shimmer", "f0_sd", "ddk_rate", "ddk_irregularity")
FEATURE_LABEL = {"hnr": "HNR (dB)", "jitter": "Jitter", "shimmer": "Shimmer", "f0_sd": "F0 SD (Hz)",
                 "ddk_rate": "Syllable rate (/s)", "ddk_irregularity": "Syllable irregularity (CV)"}
TARGETS = ("speech", "swallowing", "bulbar", "mrc_head", "fvc_pct")


# ---------- audio ----------
def read_wav(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as w:
        sr, n, width, ch = w.getframerate(), w.getnframes(), w.getsampwidth(), w.getnchannels()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype={1: np.uint8, 2: np.int16, 4: np.int32}[width]).astype(float)
    if width == 1:
        x -= 128
    x = x.reshape(-1, ch).mean(axis=1)
    return x / (np.abs(x).max() or 1), sr


def syllable_onsets(x: np.ndarray, sr: int) -> np.ndarray:
    """Times (s) of syllable energy peaks: 10 ms RMS envelope, 30 ms smoothing, peaks at least 70 ms apart."""
    hop = int(sr * 0.01)
    frames = len(x) // hop
    if frames < 10:
        return np.array([])
    env = np.sqrt((x[: frames * hop].reshape(frames, hop) ** 2).mean(axis=1))
    env = np.convolve(env, np.ones(3) / 3, mode="same")
    env_db = 20 * np.log10(env + 1e-6)
    floor, top = np.percentile(env_db, 10), env_db.max()
    peaks, _ = find_peaks(env_db, distance=7, prominence=max(3.0, 0.2 * (top - floor)),
                          height=floor + 0.35 * (top - floor))
    return peaks * 0.01


def ddk_features(x: np.ndarray, sr: int) -> dict:
    t = syllable_onsets(x, sr)
    if len(t) < 4:
        return {"ddk_rate": np.nan, "ddk_irregularity": np.nan, "syllables": len(t)}
    gaps = np.diff(t)
    return {"ddk_rate": (len(t) - 1) / (t[-1] - t[0]), "ddk_irregularity": gaps.std() / gaps.mean(), "syllables": len(t)}


# ---------- table ----------
def _num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.astype(object).where(s.astype(str).str.strip() != "-"), errors="coerce")


def load_subjects(folder: Path) -> pd.DataFrame:
    raw = pd.read_excel(folder / "VOC-ALS.xlsx", sheet_name="VOC-ALS_Data", header=None)
    raw.columns = raw.iloc[1]
    raw = raw.iloc[2:].set_index("ID")
    df = pd.DataFrame(index=raw.index)
    for k, col in CLINICAL.items():
        df[k] = raw[col] if k in ("onset", "group") else _num(raw[col])
    df["group"] = df.group.str.strip()
    df["bulbar"] = df[["speech", "salivation", "swallowing"]].sum(axis=1, min_count=3)
    for k, col in PRAAT.items():
        df[k] = pd.concat([_num(raw[f"{col}_{v}"]) for v in VOWELS], axis=1).mean(axis=1)
    return df


def add_ddk(df: pd.DataFrame, folder: Path) -> pd.DataFrame:
    rows = {}
    for sid in df.index:
        per = [ddk_features(*read_wav(p)) for s in SYLLABLES if (p := folder / f"{sid}_rhythm{s}.wav").exists()]
        rows[sid] = {k: np.nanmean([d[k] for d in per]) if per else np.nan for k in ("ddk_rate", "ddk_irregularity")}
    return df.join(pd.DataFrame.from_dict(rows, orient="index"))


# ---------- statistics ----------
def auc(score: np.ndarray, label: np.ndarray) -> float:
    pos, neg = score[label], np.sort(score[~label])
    if len(pos) < 3 or len(neg) < 3:
        return float("nan")
    ranks = (np.searchsorted(neg, pos, "left") + np.searchsorted(neg, pos, "right")) / 2
    return float(ranks.mean() / len(neg))


def boot_ci(fn, *arrays, boot: int, seed: int = 0) -> list[float]:
    rng = np.random.default_rng(seed)
    n = len(arrays[0])
    vals = [fn(*(a[idx] for a in arrays)) for idx in (rng.integers(0, n, n) for _ in range(boot))]
    vals = np.array(vals, float)
    return [float(np.nanpercentile(vals, 2.5)), float(np.nanpercentile(vals, 97.5))]


def rho(a: np.ndarray, b: np.ndarray) -> float:
    if len(a) < 5 or np.ptp(a) == 0 or np.ptp(b) == 0:
        return float("nan")
    return float(spearmanr(a, b).statistic)


def analyse(df: pd.DataFrame, boot: int = 1000) -> dict:
    out = {"subjects": {"als": int((df.group == "ALS").sum()), "healthy": int((df.group == "HC").sum()),
                        "als_bulbar_onset": int(((df.group == "ALS") & (df.onset == "bulbar")).sum())},
           "als_vs_healthy": {}, "spearman_within_als": {}, "impaired_swallowing": {}}
    als = df[df.group == "ALS"]
    for f in FEATURES:
        d = df[[f, "group"]].dropna()
        s, lab = d[f].to_numpy(float), (d.group == "ALS").to_numpy()
        a = auc(s, lab)
        sign = 1 if a >= 0.5 else -1  # report AUC in the direction ALS differs
        out["als_vs_healthy"][f] = {"auc": max(a, 1 - a), "direction": "higher in ALS" if sign > 0 else "lower in ALS",
                                    "ci95": sorted(1 - c if sign < 0 else c for c in boot_ci(auc, s, lab, boot=boot)),
                                    "n": int(len(d))}
        for t in TARGETS:
            d = als[[f, t]].dropna()
            out["spearman_within_als"].setdefault(f, {})[t] = {
                "rho": rho(d[f].to_numpy(float), d[t].to_numpy(float)),
                "ci95": boot_ci(rho, d[f].to_numpy(float), d[t].to_numpy(float), boot=boot), "n": int(len(d))}
        d = als[[f, "swallowing"]].dropna()
        s, lab = d[f].to_numpy(float), (d.swallowing <= 3).to_numpy()
        a = auc(s, lab)
        sign = 1 if a >= 0.5 else -1
        out["impaired_swallowing"][f] = {"auc": max(a, 1 - a),
                                         "ci95": sorted(1 - c if sign < 0 else c for c in boot_ci(auc, s, lab, boot=boot)),
                                         "n": int(len(d)), "impaired": int(lab.sum())}
    out["ddk_detected_subjects"] = int(df.ddk_rate.notna().sum())
    return out


def figure(df: pd.DataFrame, res: dict, path: Path) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, (a1, a2) = plt.subplots(1, 2, figsize=(10, 4.2), gridspec_kw={"width_ratios": [1.25, 1]})
    m = np.array([[res["spearman_within_als"][f][t]["rho"] for t in TARGETS] for f in FEATURES])
    im = a1.imshow(m, cmap="RdBu_r", vmin=-0.6, vmax=0.6)
    a1.set_xticks(range(len(TARGETS)), ["Speech", "Swallowing", "Bulbar items", "Head MRC", "FVC %"], fontsize=8,
                  rotation=35, ha="right")
    a1.set_yticks(range(len(FEATURES)), [FEATURE_LABEL[f] for f in FEATURES], fontsize=8)
    for i in range(len(FEATURES)):
        for j in range(len(TARGETS)):
            a1.text(j, i, f"{m[i, j]:.2f}", ha="center", va="center", fontsize=7.5,
                    color="white" if abs(m[i, j]) > 0.4 else "black")
    fig.colorbar(im, ax=a1, fraction=0.04, label="Spearman rho (ALS only)")
    a1.set_title("Voice vs clinical scores, people with ALS", fontsize=9)

    als = df[df.group == "ALS"].dropna(subset=["ddk_rate", "swallowing"])
    hc = df[(df.group == "HC")].ddk_rate.dropna()
    jitter = np.random.default_rng(1).uniform(-0.12, 0.12, len(als))
    a2.scatter(als.swallowing + jitter, als.ddk_rate, s=14, alpha=0.7, color="#eb6834", label="ALS")
    a2.scatter(np.full(len(hc), 5) + np.random.default_rng(2).uniform(-0.12, 0.12, len(hc)), hc, s=14, alpha=0.5,
               color="#2a78d6", label="healthy")
    a2.set_xticks([2, 3, 4, 5], ["2", "3", "4", "healthy"])
    a2.set(xlabel="ALSFRS-R swallowing item", ylabel="Syllable rate (/s), /pa ta ka/",
           title="Syllable rate by swallowing score", xlim=(1.5, 5.5))
    a2.title.set_fontsize(9)
    a2.legend(frameon=False, fontsize=8)
    fig.suptitle("VOC-ALS, real data (102 ALS, 51 healthy), exploratory", fontsize=10)
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def main(argv=None):
    ap = argparse.ArgumentParser(description="VOC-ALS voice features vs bulbar decline")
    ap.add_argument("--dir", default=str(ROOT / "data" / "raw" / "vocals"))
    ap.add_argument("--boot", type=int, default=1000)
    a = ap.parse_args(argv)
    folder = Path(a.dir)
    df = add_ddk(load_subjects(folder), folder)
    res = analyse(df, a.boot)
    figure(df, res, ROOT / "paper" / "figures" / "vocals_voc_als.png")
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
