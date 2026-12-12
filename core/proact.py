"""PRO-ACT export -> CONTRACT visit table.

Input: the PRO-ACT CSV export in $PROACT_DIR (default data/raw/proact/). Files used (matched case-insensitively):
  *ALSFRS*.csv        one row per ALSFRS(-R) assessment  -> defines the visits
  *FVC*.csv           forced vital capacity, up to 3 trials (% of normal)
  *VITAL*.csv         vital signs (weight + units)
  *DEMOGRAPHIC*.csv   age, sex
  *ALSHISTORY*.csv    site of onset, onset delta
Column names follow the public PRO-ACT data dictionary as we remember it [unconfirmed until checked on the real export];
the aliases below make the loader tolerant to small variations.

Harmonisation ALSFRS vs ALSFRS-R:
  * ALSFRS-R items R1 dyspnea / R2 orthopnea / R3 respiratory insufficiency -> q10 / q11 / q12.
  * Original ALSFRS has a single Q10 respiratory item. Its anchors describe dyspnea, so it maps to q10_dyspnea;
    q11 / q12 stay null (never imputed, never 0). alsfrs_total is then null too (not comparable to the 48-point scale).
  * Q5: q5_cutting = Q5a (without gastrostomy), else Q5b (with gastrostomy).
  * alsfrs_total = sum of the 12 items when all present, else the export's ALSFRS_R_Total, else null.

Alignment: every ALSFRS assessment is a visit (visit_day = PRO-ACT delta, days from trial entry). FVC and weight are
attached from the nearest measurement within +-7 days (WINDOW_DAYS), else null. weight_baseline_kg = the patient's
first recorded weight. FVC % predicted = best (max) of the trials.

Run: python -m core.proact  [--src DIR] [--out FILE]
"""
from __future__ import annotations

import argparse
import glob
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd

WINDOW_DAYS = 7
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC = ROOT / "data" / "raw" / "proact"
DEFAULT_OUT = ROOT / "data" / "processed" / "proact_visits.parquet"

ITEMS = ["q1_speech", "q2_salivation", "q3_swallowing", "q4_handwriting", "q5_cutting", "q6_dressing",
         "q7_turning", "q8_walking", "q9_stairs", "q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency"]

# contract item -> PRO-ACT column candidates (lower-case)
ALSFRS_COLS = {
    "q1_speech": ["q1_speech"],
    "q2_salivation": ["q2_salivation"],
    "q3_swallowing": ["q3_swallowing"],
    "q4_handwriting": ["q4_handwriting"],
    "q5a": ["q5a_cutting_without_gastrostomy", "q5a_cutting"],
    "q5b": ["q5b_cutting_with_gastrostomy", "q5b_cutting"],
    "q6_dressing": ["q6_dressing_and_hygiene", "q6_dressing"],
    "q7_turning": ["q7_turning_in_bed", "q7_turning"],
    "q8_walking": ["q8_walking"],
    "q9_stairs": ["q9_climbing_stairs", "q9_stairs"],
    "q10_old": ["q10_respiratory"],
    "r1": ["r_1_dyspnea", "r1_dyspnea"],
    "r2": ["r_2_orthopnea", "r2_orthopnea"],
    "r3": ["r_3_respiratory_insufficiency", "r3_respiratory_insufficiency"],
    "total_r": ["alsfrs_r_total"],
    "day": ["alsfrs_delta", "delta"],
}


def _find(src: Path, key: str) -> Path | None:
    hits = [p for p in glob.glob(str(src / "*.csv")) if key.lower() in Path(p).name.lower()]
    return Path(sorted(hits)[0]) if hits else None


def _read(src: Path, key: str) -> pd.DataFrame | None:
    p = _find(src, key)
    if p is None:
        return None
    df = pd.read_csv(p, low_memory=False, encoding="utf-8-sig")
    df.columns = [c.strip().lower() for c in df.columns]
    return df


def _col(df: pd.DataFrame, names: list[str]) -> pd.Series:
    for n in names:
        if n in df.columns:
            return pd.to_numeric(df[n], errors="coerce")
    return pd.Series(np.nan, index=df.index)


def _pid(df: pd.DataFrame) -> pd.Series:
    c = "subject_id" if "subject_id" in df.columns else df.columns[0]
    return df[c].astype(str)


def load_alsfrs(src: Path) -> pd.DataFrame:
    raw = _read(src, "alsfrs")
    if raw is None:
        raise FileNotFoundError(f"no *ALSFRS*.csv in {src}")
    c = {k: _col(raw, v) for k, v in ALSFRS_COLS.items()}
    out = pd.DataFrame({"patient_id": _pid(raw), "visit_day": c["day"]})
    for it in ["q1_speech", "q2_salivation", "q3_swallowing", "q4_handwriting", "q6_dressing", "q7_turning",
               "q8_walking", "q9_stairs"]:
        out[it] = c[it]
    out["q5_cutting"] = c["q5a"].fillna(c["q5b"])
    is_r = c["r1"].notna() | c["r2"].notna() | c["r3"].notna()
    out["q10_dyspnea"] = c["r1"].where(is_r, c["q10_old"])
    out["q11_orthopnea"] = c["r2"].where(is_r)
    out["q12_resp_insufficiency"] = c["r3"].where(is_r)
    out["alsfrs_version"] = np.where(is_r, "ALSFRS-R", np.where(c["q10_old"].notna(), "ALSFRS", None))
    summed = out[ITEMS].sum(axis=1, min_count=len(ITEMS))
    out["alsfrs_total"] = summed.fillna(c["total_r"].where(is_r))
    out = out.dropna(subset=["visit_day"])
    out["visit_day"] = out["visit_day"].astype(int)
    # one visit per patient-day (duplicate assessments on the same day: keep the most complete)
    out["_n"] = out[ITEMS].notna().sum(axis=1)
    out = out.sort_values(["patient_id", "visit_day", "_n"]).drop_duplicates(["patient_id", "visit_day"], keep="last")
    return out.drop(columns="_n").reset_index(drop=True)


def load_height(src: Path) -> pd.Series:
    """Median height (cm) per patient from vital signs; inches converted, implausible values dropped."""
    raw = _read(src, "vital")
    if raw is None or "height" not in raw:
        return pd.Series(dtype=float)
    h = _col(raw, ["height"])
    units = raw.get("height_units", pd.Series("", index=raw.index)).astype(str).str.lower()
    h = h.where(~units.str.startswith(("inch", "in")), h * 2.54)
    h = h.where((h > 120) & (h < 220))
    return h.groupby(_pid(raw)).median().dropna()


def _fit_normal_model(liters_normal: pd.Series, X: pd.DataFrame):
    """Least squares: predicted-normal FVC (L) ~ 1 + height_cm + age + male, fitted on rows where the export has it."""
    ok = liters_normal.notna() & X.notna().all(axis=1)
    if ok.sum() < 50:
        return None
    A = np.column_stack([np.ones(ok.sum()), X[ok].to_numpy(float)])
    coef, *_ = np.linalg.lstsq(A, liters_normal[ok].to_numpy(float), rcond=None)
    return coef


def load_fvc(src: Path, static: pd.DataFrame | None = None, height: pd.Series | None = None) -> pd.DataFrame:
    """FVC % predicted per measurement. Source, in order: recorded pct_of_normal (best trial); best litres / the
    export's subject_normal (predicted litres); best litres / predicted normal from a height+age+sex linear model
    fitted on the rows that do have subject_normal (in-data, no external reference equation) [assumed method]."""
    raw = _read(src, "fvc")
    cols = ["patient_id", "day", "fvc_pct_pred", "fvc_source"]
    if raw is None:
        return pd.DataFrame(columns=cols)
    pid = _pid(raw)
    pct_cols = [c for c in raw.columns if c.startswith("pct_of_normal")]
    lit_cols = [c for c in raw.columns if c.startswith("subject_liters")]
    pct = raw[pct_cols].apply(pd.to_numeric, errors="coerce").max(axis=1) if pct_cols else pd.Series(np.nan, index=raw.index)
    units = raw.get("forced_vital_capacity_units", pd.Series("", index=raw.index)).astype(str)
    lit = raw[lit_cols].apply(pd.to_numeric, errors="coerce").max(axis=1) if lit_cols else pd.Series(np.nan, index=raw.index)
    lit = lit.where((units != "%") & (lit > 0.1) & (lit < 8))
    normal = _col(raw, ["subject_normal"]).where(lambda x: (x > 1) & (x < 9))
    out = pd.DataFrame({"patient_id": pid, "day": _col(raw, ["forced_vital_capacity_delta", "fvc_delta", "delta"]),
                        "fvc_pct_pred": pct, "fvc_source": np.where(pct.notna(), "recorded", None)})
    from_normal = out.fvc_pct_pred.isna() & lit.notna() & normal.notna()
    out.loc[from_normal, "fvc_pct_pred"] = 100 * lit[from_normal] / normal[from_normal]
    out.loc[from_normal, "fvc_source"] = "subject_normal"
    if static is not None and height is not None and len(height):
        st = static.drop_duplicates("patient_id").set_index("patient_id")
        X = pd.DataFrame({"height": pid.map(height), "age": pid.map(pd.to_numeric(st.get("age"), errors="coerce")),
                          "male": pid.map((st.get("sex") == "M").astype(float).where(st.get("sex").notna()))},
                         index=raw.index)
        coef = _fit_normal_model(normal, X)
        need = out.fvc_pct_pred.isna() & lit.notna() & X.notna().all(axis=1)
        if coef is not None and need.any():
            pred = coef[0] + X[need].to_numpy(float) @ coef[1:]
            out.loc[need, "fvc_pct_pred"] = 100 * lit[need].to_numpy(float) / pred
            out.loc[need, "fvc_source"] = "model_normal"
    out = out.dropna(subset=["day", "fvc_pct_pred"])
    return out[(out.fvc_pct_pred > 3) & (out.fvc_pct_pred < 200)][cols]


def load_weight(src: Path) -> pd.DataFrame:
    raw = _read(src, "vital")
    if raw is None:
        return pd.DataFrame(columns=["patient_id", "day", "weight_kg"])
    w = _col(raw, ["weight"])
    units = raw.get("weight_units", pd.Series("", index=raw.index)).astype(str).str.lower()
    w = w.where(~units.str.startswith(("pound", "lb")), w * 0.45359237)
    df = pd.DataFrame({"patient_id": _pid(raw), "day": _col(raw, ["vital_signs_delta", "delta"]), "weight_kg": w})
    df = df.dropna()
    return df[(df.weight_kg > 20) & (df.weight_kg < 250)]  # drop unit/entry errors


def load_static(src: Path) -> pd.DataFrame:
    demo = _read(src, "demographic")
    hist = _read(src, "alshistory")
    parts = []
    if demo is not None:
        sex = demo.get("sex", pd.Series(None, index=demo.index)).astype(str).str.strip().str.upper().str[:1]
        parts.append(pd.DataFrame({"patient_id": _pid(demo), "age": _col(demo, ["age"]),
                                   "sex": sex.where(sex.isin(["F", "M"]))}).drop_duplicates("patient_id"))
    if hist is not None:
        site = hist.get("site_of_onset", pd.Series("", index=hist.index)).fillna("").astype(str).str.lower()
        # some trials code onset only as 0/1 dummy columns (Site_of_Onset___Bulbar, ___Limb, ___Spine, ...)
        dummy = lambda k: _col(hist, [f"site_of_onset___{k}"]).fillna(0) == 1
        bulbar = site.str.contains("bulbar") | dummy("bulbar") | dummy("limb_and_bulbar")
        spinal = site.str.contains("limb|spin") | dummy("limb") | dummy("spine")
        # mixed "Limb and Bulbar" -> bulbar: the bulbar component is what drives dysphagia risk [assumed]
        onset = np.where(bulbar, "bulbar", np.where(spinal, "spinal", None))
        h = pd.DataFrame({"patient_id": _pid(hist), "onset": onset, "onset_day": _col(hist, ["onset_delta"])})
        # history can have several rows per patient: keep the first non-null of each field
        parts.append(h.groupby("patient_id", as_index=False).first())
    if not parts:
        return pd.DataFrame(columns=["patient_id"])
    out = parts[0]
    for p in parts[1:]:
        out = out.merge(p, on="patient_id", how="outer")
    return out


def _attach_nearest(visits: pd.DataFrame, meas: pd.DataFrame, col: str) -> pd.Series:
    """Nearest measurement within +-WINDOW_DAYS of each visit, per patient."""
    if meas.empty:
        return pd.Series(np.nan, index=visits.index)
    v = visits[["patient_id", "visit_day"]].reset_index().sort_values("visit_day")
    m = meas.rename(columns={"day": "visit_day"}).sort_values("visit_day")
    m["visit_day"] = m["visit_day"].astype(v["visit_day"].dtype)
    j = pd.merge_asof(v, m[["patient_id", "visit_day", col]], on="visit_day", by="patient_id",
                      direction="nearest", tolerance=WINDOW_DAYS)
    return j.set_index("index")[col].reindex(visits.index)


def build_visits(src: Path | str | None = None) -> pd.DataFrame:
    src = Path(src or os.environ.get("PROACT_DIR") or DEFAULT_SRC)
    v = load_alsfrs(src)
    wt, static = load_weight(src), load_static(src)
    fvc = load_fvc(src, static, load_height(src))
    v["fvc_pct_pred"] = _attach_nearest(v, fvc, "fvc_pct_pred")
    v["fvc_source"] = _attach_nearest(v, fvc, "fvc_source")
    v["weight_kg"] = _attach_nearest(v, wt, "weight_kg")
    base = wt.sort_values("day").groupby("patient_id")["weight_kg"].first()
    v["weight_baseline_kg"] = v["patient_id"].map(base)
    v = v.merge(static, on="patient_id", how="left")
    for c in ["age", "sex", "onset", "onset_day"]:
        if c not in v:
            v[c] = None
    v["days_since_onset"] = v["visit_day"] - pd.to_numeric(v["onset_day"], errors="coerce")
    v["synthetic"] = False
    cols = ["patient_id", "synthetic", "visit_day", *ITEMS, "alsfrs_total", "alsfrs_version", "weight_kg",
            "weight_baseline_kg", "fvc_pct_pred", "fvc_source", "onset", "age", "sex", "days_since_onset"]
    return v[cols].sort_values(["patient_id", "visit_day"]).reset_index(drop=True)


def _clean(x):
    if x is None or (isinstance(x, float) and np.isnan(x)) or x is pd.NA:
        return None
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.floating,)):
        return float(x)
    return x


def to_records(df: pd.DataFrame) -> list[dict]:
    """Flat visit table -> CONTRACT visit records (nested alsfrs, sensor null)."""
    recs = []
    for r in df.to_dict("records"):
        r = {k: _clean(v) for k, v in r.items()}
        items = {k: (int(r[k]) if r[k] is not None else None) for k in ITEMS}
        recs.append({"patient_id": r["patient_id"], "synthetic": r["synthetic"], "visit_day": r["visit_day"],
                     "alsfrs": items, "alsfrs_total": r["alsfrs_total"], "weight_kg": r["weight_kg"],
                     "weight_baseline_kg": r["weight_baseline_kg"], "fvc_pct_pred": r["fvc_pct_pred"],
                     "onset": r["onset"], "age": r["age"], "sex": r["sex"],
                     "days_since_onset": r["days_since_onset"], "sensor": None})
    return recs


def cohort_summary(df: pd.DataFrame) -> dict:
    per = df.groupby("patient_id")
    follow = per["visit_day"].max() - per["visit_day"].min()
    return {
        "n_patients": int(per.ngroups),
        "n_visits": int(len(df)),
        "visits_per_patient_median": float(per.size().median()),
        "followup_days_median": float(follow.median()),
        "pct_visits_with_fvc": round(100 * df["fvc_pct_pred"].notna().mean(), 1),
        "fvc_source_counts": {str(k): int(v) for k, v in df["fvc_source"].value_counts().items()},
        "pct_visits_with_weight": round(100 * df["weight_kg"].notna().mean(), 1),
        "pct_visits_alsfrs_r": round(100 * (df["alsfrs_version"] == "ALSFRS-R").mean(), 1),
        "onset_counts": {str(k): int(v) for k, v in per["onset"].first().value_counts(dropna=False).items()},
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--src", default=None, help="PRO-ACT CSV folder (default $PROACT_DIR or data/raw/proact)")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    a = ap.parse_args(argv)
    df = build_visits(a.src)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(a.out, index=False)
    print(json.dumps(cohort_summary(df), indent=2))
    print(f"wrote {len(df)} visits -> {a.out}")


if __name__ == "__main__":
    main()
