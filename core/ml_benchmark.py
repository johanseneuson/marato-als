"""Machine-learning and neural survival models against our Weibull forecast, on the fixed-landmark rows of core.landmark_eval.

Same patient split (seed 2026), same training rows (every at-risk landmark row of the training patients), same
evaluation (one row per held-out patient at 0, 6 and 12 months after the first visit, core.landmark_eval), so every
number is comparable with core.landmark_eval.

  model            our landmark Weibull AFT (core.forecast)
  first_visit_cox  Cox on first-visit features, carried forward (core.baseline): the "predict once" comparator
  latest_cox       Cox on the current visit only
  rsf              Random Survival Forest (scikit-survival)
  gb_cox           gradient-boosted Cox model (scikit-survival)
  deephit_mlp      neural network, discrete time (30-day bins), DeepHit likelihood for one risk (no ranking loss)
  deephit_gru      the same head on a GRU that reads the last SEQ visits (Dynamic-DeepHit-style history)

The GRU is the flexible test of "does the history add anything?": it sees the raw sequence of past visits instead of
the slopes we engineered.

    pip install -r requirements-ml.txt   (Windows + Python 3.13: pip install --no-deps scikit-survival)
    python -m core.ml_benchmark --data synth|proact [--boot 200] [--max-train 30000]
"""
from __future__ import annotations

import argparse
import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

from core.baseline import FirstVisitCox, carried_forward
from core.forecast import HORIZONS, Forecaster, features, split_patients
from core.landmark import build_landmarks
from core.landmark_eval import LANDMARKS, LatestCox, landmark_rows, score
from core.outcomes import EVENTS

ROOT = Path(__file__).resolve().parent.parent
BIN = 30.0          # days per discrete-time bin for the neural models
N_BINS = 25         # 0-750 days, then one "later" bin
SEQ = 5             # visits the GRU reads (current + 4 earlier)
ML_METHODS = ("model", "first_visit_cox", "latest_cox", "rsf", "gb_cox", "deephit_mlp", "deephit_gru")


class Prep:
    """Median imputation + standardisation fitted on the training rows."""

    def fit(self, x: pd.DataFrame) -> Prep:
        self.medians = x.median().fillna(0)
        x = x.fillna(self.medians)
        self.cols = [c for c in x.columns if x[c].std() > 0]
        self.mean, self.std = x[self.cols].mean(), x[self.cols].std()
        return self

    def __call__(self, x: pd.DataFrame) -> np.ndarray:
        return ((x.fillna(self.medians)[self.cols] - self.mean) / self.std).to_numpy(np.float32)


def at_risk(lm: pd.DataFrame, event: str) -> pd.DataFrame:
    return lm[lm[f"{event}_at_risk"] & (lm[f"{event}_time"] > 0)]


def subsample(rows: pd.DataFrame, n: int, seed: int) -> pd.DataFrame:
    return rows if len(rows) <= n else rows.sample(n, random_state=seed)


# ---------------------------------------------------------------- scikit-survival models
class SksurvModel:
    def __init__(self, kind: str, seed: int = 2026, max_train: int = 30000):
        self.kind, self.seed, self.max_train = kind, seed, max_train

    def fit(self, train: pd.DataFrame, event: str) -> SksurvModel:
        from sksurv.ensemble import GradientBoostingSurvivalAnalysis, RandomSurvivalForest
        from sksurv.util import Surv
        rows = subsample(at_risk(train, event), self.max_train, self.seed)
        self.prep = Prep().fit(features(rows))
        y = Surv.from_arrays(rows[f"{event}_event"].to_numpy(bool), rows[f"{event}_time"].to_numpy(float))
        if self.kind == "rsf":
            self.est = RandomSurvivalForest(n_estimators=200, min_samples_leaf=30, max_features="sqrt",
                                            max_samples=min(len(rows), 8000), n_jobs=-1, random_state=self.seed)
        else:
            self.est = GradientBoostingSurvivalAnalysis(loss="coxph", n_estimators=300, learning_rate=0.05,
                                                        max_depth=3, subsample=0.8, random_state=self.seed)
        self.est.fit(self.prep(features(rows)), y)
        return self

    def risk(self, rows: pd.DataFrame, times) -> np.ndarray:
        fns = self.est.predict_survival_function(self.prep(features(rows)))
        out = np.empty((len(rows), len(times)))
        for i, f in enumerate(fns):
            out[i] = 1 - f(np.clip(np.asarray(times, float), f.domain[0], f.domain[1]))
        return out


# ---------------------------------------------------------------- neural discrete-time survival (DeepHit likelihood)
def _bins(time: np.ndarray) -> np.ndarray:
    return np.minimum((time // BIN).astype(int), N_BINS)


def deephit_loss(logits, b, e):
    """Negative log-likelihood: an event in bin b has mass p_b; a row censored in bin b is still event-free when bin b
    starts, so it has mass sum_{j >= b} p_j (the last bin is "after 750 days", so that sum is never empty)."""
    import torch
    logp = torch.log_softmax(logits, 1)
    ev = logp.gather(1, b[:, None])[:, 0]
    later = torch.logsumexp(logp.masked_fill(torch.arange(logp.shape[1])[None, :] < b[:, None], -1e9), 1)
    return -(torch.where(e, ev, later)).mean()


class NeuralSurv:
    """MLP on the current landmark features, or a GRU over the last SEQ visits of the patient."""

    def __init__(self, recurrent: bool, seed: int = 2026, epochs: int = 25, max_train: int = 60000):
        self.recurrent, self.seed, self.epochs, self.max_train = recurrent, seed, epochs, max_train

    def _seq(self, lm_all: pd.DataFrame, rows: pd.DataFrame) -> np.ndarray:
        """(n, SEQ, f): for each row, its patient's visits up to and including it, left-padded with zeros, plus the
        days since that visit as an extra channel."""
        x = self.prep(features(lm_all))
        x = np.concatenate([x, np.zeros((len(x), 1), np.float32)], 1)
        days = lm_all.visit_day.to_numpy(float)
        pid_arr = lm_all.patient_id.to_numpy()
        order = np.lexsort((days, pid_arr))
        pos: dict = {}
        for q in order:  # row positions of each patient, in visit order
            pos.setdefault(pid_arr[q], []).append(q)
        out = np.zeros((len(rows), SEQ, x.shape[1]), np.float32)
        for i, (pid, day) in enumerate(zip(rows.patient_id, rows.visit_day)):
            hist = [q for q in pos[pid] if days[q] <= day][-SEQ:]
            h = x[hist].copy()
            h[:, -1] = (day - days[hist]) / 365.0
            out[i, SEQ - len(hist):] = h
        return out

    def _inputs(self, lm_all, rows):
        return self._seq(lm_all, rows) if self.recurrent else self.prep(features(rows))

    def _net(self, f: int):
        import torch.nn as nn

        class Head(nn.Module):
            def __init__(s, recurrent):
                super().__init__()
                s.recurrent = recurrent
                s.gru = nn.GRU(f, 64, batch_first=True) if recurrent else None
                s.mlp = nn.Sequential(nn.Linear(64 if recurrent else f, 64), nn.ReLU(), nn.Dropout(0.1),
                                      nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, N_BINS + 1))

            def forward(s, x):
                if s.recurrent:
                    x = s.gru(x)[1][-1]
                return s.mlp(x)
        return Head(self.recurrent)

    def fit(self, train: pd.DataFrame, event: str) -> NeuralSurv:
        import torch
        torch.manual_seed(self.seed)
        rows = subsample(at_risk(train, event), self.max_train, self.seed)
        self.prep = Prep().fit(features(at_risk(train, event)))
        self.lm_all = train
        x = torch.tensor(self._inputs(train, rows))
        b = torch.tensor(_bins(rows[f"{event}_time"].to_numpy(float)))
        e = torch.tensor(rows[f"{event}_event"].to_numpy(bool))
        # 10% of training patients for early stopping
        pids = rows.patient_id.unique()
        val = set(np.random.default_rng(self.seed).choice(pids, max(1, len(pids) // 10), replace=False))
        v = torch.tensor(rows.patient_id.isin(val).to_numpy())
        self.net = self._net(x.shape[-1])
        opt = torch.optim.Adam(self.net.parameters(), lr=1e-3, weight_decay=1e-4)
        best, best_state, bad = np.inf, None, 0
        tr = torch.nonzero(~v)[:, 0]
        for _ in range(self.epochs):
            self.net.train()
            for k in tr[torch.randperm(len(tr))].split(512):
                opt.zero_grad()
                deephit_loss(self.net(x[k]), b[k], e[k]).backward()
                opt.step()
            self.net.eval()
            with torch.no_grad():
                loss = float(deephit_loss(self.net(x[v]), b[v], e[v])) if v.any() else 0.0
            if loss < best - 1e-4:
                best, bad = loss, 0
                best_state = {k: t.clone() for k, t in self.net.state_dict().items()}
            else:
                bad += 1
                if bad >= 5:
                    break
        if best_state:
            self.net.load_state_dict(best_state)
        return self

    def risk(self, rows: pd.DataFrame, times, lm_all: pd.DataFrame) -> np.ndarray:
        import torch
        self.net.eval()
        with torch.no_grad():
            p = torch.softmax(self.net(torch.tensor(self._inputs(lm_all, rows))), 1).numpy()
        cif = np.cumsum(p, 1)  # P(event in bins 0..k)
        k = np.minimum((np.asarray(times, float) // BIN).astype(int) - 1, N_BINS)
        return np.stack([cif[:, kk] if kk >= 0 else np.zeros(len(rows)) for kk in k], 1)


# ---------------------------------------------------------------- evaluation
def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str, boot: int = 200, seed: int = 2026,
             max_train: int = 30000, epochs: int = 25, methods=ML_METHODS) -> dict:
    times = np.array(HORIZONS, float)
    model = Forecaster().fit(train, data)
    fvc = FirstVisitCox().fit(train)
    out: dict = {"data": data, "landmarks_days": list(LANDMARKS), "boot": boot, "max_train_rows": max_train,
                 "methods": list(methods)}
    for e in EVENTS:
        fitted = {"latest_cox": LatestCox().fit(train, e)}
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            for name in ("rsf", "gb_cox"):
                if name in methods:
                    fitted[name] = SksurvModel(name, seed, max_train).fit(train, e)
            if "deephit_mlp" in methods:
                fitted["deephit_mlp"] = NeuralSurv(False, seed, epochs).fit(train, e)
            if "deephit_gru" in methods:
                fitted["deephit_gru"] = NeuralSurv(True, seed, epochs).fit(train, e)
        out[e] = {}
        for day in LANDMARKS:
            rows = landmark_rows(test, e, day)
            key = f"month_{round(day / 30.4)}"
            if len(rows) < 5:
                out[e][key] = {"patients": int(len(rows)), "note": "too few patients"}
                continue
            mask = test.set_index(["patient_id", "visit_day"]).index.isin(
                rows.set_index(["patient_id", "visit_day"]).index)
            risks = {"model": 1 - model.survival(features(rows), e, times)}
            if "first_visit_cox" in methods:
                order = test[mask].reset_index(drop=True)[["patient_id", "visit_day"]]
                s = carried_forward(fvc, test, pd.Series(mask, index=test.index), e)(times)
                s = pd.DataFrame(s, index=pd.MultiIndex.from_frame(order)).loc[
                    list(zip(rows.patient_id, rows.visit_day))].to_numpy()
                risks["first_visit_cox"] = 1 - s
            risks["latest_cox"] = fitted["latest_cox"].risk(rows, times)
            for name in ("rsf", "gb_cox"):
                if name in fitted:
                    risks[name] = fitted[name].risk(rows, times)
            for name in ("deephit_mlp", "deephit_gru"):
                if name in fitted:
                    risks[name] = fitted[name].risk(rows, times, test)
            out[e][key] = score(rows, e, risks, boot, seed)
    return out


def table(res: dict) -> str:
    methods = res["methods"]
    head = "| outcome | landmark | patients (events) | " + " | ".join(methods) + " |"
    lines = [head, "|" + "---|" * (3 + len(methods))]
    for e in EVENTS:
        for key, r in res[e].items():
            if "model" not in r:
                continue
            cells = []
            for m in methods:
                if m not in r:
                    cells.append("n/a")
                    continue
                c = f"{r[m]['c_index']:.2f}"
                gap = r.get(f"gap_vs_{m}")
                if gap:  # model minus m; show m minus model so a positive number means "beats our model"
                    lo, hi = gap["ci95"]
                    c += f" ({-gap['c_index']:+.2f}, {-hi:+.2f} to {-lo:+.2f})"
                cells.append(c)
            lines.append(f"| {e} | {key.split('_')[1]} mo | {r['patients']} ({r['events']}) | " + " | ".join(cells) + " |")
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    ap.add_argument("--max-train", type=int, default=30000)
    ap.add_argument("--epochs", type=int, default=25)
    args = ap.parse_args()
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    res = evaluate(train, test, args.data, args.boot, max_train=args.max_train, epochs=args.epochs)
    path = ROOT / "data" / "models" / f"ml_benchmark_{args.data}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(res, indent=2))
    print("C-index (difference from our model, 95% CI; positive = beats our model)")
    print(table(res))
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
