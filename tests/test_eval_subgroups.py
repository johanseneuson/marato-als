import numpy as np
import pandas as pd

from core.eval_subgroups import cindex, metrics_with_ci, subgroup_masks, weighted_auc


def test_metrics_perfect_and_random():
    rng = np.random.default_rng(0)
    n = 400
    t = rng.uniform(10, 800, n)
    e = rng.random(n) < 0.7
    perfect = -t  # earlier event = higher risk
    assert cindex(t, e, perfect) > 0.99
    assert weighted_auc(t, e, perfect, np.ones(n)) > 0.99
    noise = rng.random(n)
    assert 0.4 < cindex(t, e, noise) < 0.6
    df = pd.DataFrame({"patient_id": np.arange(n) // 4, "time": t, "event": e, "risk": perfect, "w": np.ones(n)})
    m = metrics_with_ci(df, boot=20)
    lo, hi = m["c_index_ci95"]
    assert lo <= m["c_index"] <= hi + 1e-9 and m["patients"] == 100


def test_too_few_events_gives_nan():
    t = np.array([100.0, 200, 300, 400])
    e = np.array([True, False, False, False])
    assert np.isnan(cindex(t, e, -t)) and np.isnan(weighted_auc(t, e, -t, np.ones(4)))


def test_subgroup_masks():
    rows = pd.DataFrame({"visit_number": [1, 2, 3, 5], "onset": ["bulbar", "spinal", "spinal", None],
                         "fvc_source": ["recorded", None, "model_normal", "subject_normal"]})
    m = {name: mask.tolist() for _, name, mask in subgroup_masks(rows)}
    assert m["visit 3+"] == [False, False, True, True]
    assert m["FVC missing"] == [False, True, False, False]
    assert m["bulbar onset"] == [True, False, False, False]
