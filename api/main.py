"""Talaia API (memory/CONTRACT.md). Serves synthetic patients only; real data never leaves data/.

    python -m api.main                  # http://localhost:8000
    python -m api.main --host 0.0.0.0   # also reachable from a phone on the same network (NeckSense)
"""
from __future__ import annotations

import argparse
import copy
import json
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

import re

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from api.links import Links
from core import explain, guidelines, summaries
from core.forecast import load_model
from core.schema import ALSFRS_ITEMS
from core.synth import load_visits

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "fixtures"
MODELS = ROOT / "data" / "models"
FIGURES = ROOT / "paper" / "figures"


# Plausible ranges: anything outside is a typo or a broken client, answered with 422 instead of a silent forecast.
# NaN and infinity are refused everywhere (they would also break JSON on the way out).
MAX_VISITS = 200
Item = Annotated[int, Field(ge=0, le=4)]
Day = Annotated[int, Field(ge=0, le=36_500)]


def num(lo: float, hi: float):
    return Annotated[float, Field(ge=lo, le=hi)]


class SensorIn(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    neck_peak_vel_dps: num(0, 2000) | None = None
    neck_smoothness: num(-100, 100) | None = None
    neck_offplane_ratio: num(0, 10) | None = None
    hold_s: num(0, 600) | None = None
    # Optional (older clients do not send them): left-right movement, same definitions as the neck_* fields, and the
    # pa-ta-ka voice test as in core/vocals.py (syllables per second; SD / mean of the gaps between syllables).
    turn_peak_vel_dps: num(0, 2000) | None = None
    turn_smoothness: num(-100, 100) | None = None
    turn_offplane_ratio: num(0, 10) | None = None
    ddk_rate: num(0, 20) | None = None
    ddk_irregularity: num(0, 5) | None = None


class SensorPost(SensorIn):
    """What the phone posts: the measures, plus the patient's code when it has one."""
    code: Annotated[str, Field(pattern=r"^\d{6}$")] | None = None


class CodeIn(BaseModel):
    code: Annotated[str, Field(pattern=r"^\d{6}$")]


class VisitIn(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    patient_id: Annotated[str, Field(min_length=1, max_length=64)]
    synthetic: bool
    visit_day: Day
    alsfrs: dict[str, Item | None]
    alsfrs_total: Annotated[int, Field(ge=0, le=48)] | None = None
    weight_kg: num(10, 400) | None = None
    weight_baseline_kg: num(10, 400) | None = None
    fvc_pct_pred: num(0, 250) | None = None
    onset: str | None = None
    age: Annotated[int, Field(ge=0, le=120)] | None = None
    sex: str | None = None
    days_since_onset: Day | None = None
    sensor: SensorIn | None = None


class ForecastIn(BaseModel):
    visits: Annotated[list[VisitIn], Field(max_length=MAX_VISITS)]


class SummaryIn(BaseModel):
    forecast: dict
    lang: str = "en"


def load_patients() -> dict[str, list[dict]]:
    """The synthetic cohort if generated, else the committed fixture; the demo patient always comes first."""
    demo = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))
    patients = {demo["patient_id"]: demo["visits"]}
    cohort = ROOT / "data" / "processed" / "synth_visits.parquet"
    if cohort.exists():
        visits = [v.to_dict() for v in load_visits(cohort)]
    else:
        small = json.loads((FIXTURES / "synth_small.json").read_text(encoding="utf-8"))
        visits = [v for p in small["patients"] for v in p["visits"]]
    for v in visits:
        if v["patient_id"] != demo["patient_id"]:
            patients.setdefault(v["patient_id"], []).append(v)
    return patients


class CohortForecasts:
    """Latest-visit forecast of every patient for the clinic view: computed once per loaded model, in the background."""

    def __init__(self, model, patients: dict[str, list[dict]]):
        self.model, self.patients = model, patients
        self.id = uuid.uuid4().hex  # lets the page drop rows cached from an earlier server run
        self.rows: list[dict] = []
        self.failed = 0
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        with self._lock:
            if self._thread is None:
                self._thread = threading.Thread(target=self._run, daemon=True)
                self._thread.start()

    def wait(self) -> None:
        self.start()
        self._thread.join()

    def _run(self) -> None:
        for pid, visits in list(self.patients.items()):
            try:
                f = self.model.predict(sorted(visits, key=lambda v: v["visit_day"]))
                self.rows.append({
                    "patient": {"patient_id": pid, "synthetic": visits[0]["synthetic"], "n_visits": len(visits),
                                "onset": visits[0]["onset"]},
                    "forecast": {**{e: {k: f[e][k] for k in ("median_days", "p90_days")} for e in ("nutrition", "niv")},
                                 "p_resp_first": f["p_resp_first"], "act_before_day": f["act_before_day"]},
                })
            except Exception:  # one bad record must not stop the list; it is counted and shown
                self.failed += 1


def create_app(model=None, patients: dict[str, list[dict]] | None = None, links: Links | None = None) -> FastAPI:
    patients = load_patients() if patients is None else patients
    current = {"patient_id": next(iter(patients), None)}  # the patient on screen, for sensor readings
    latest = {"seq": 0, "patient_id": None, "received_at": None}  # last NeckSense reading, for the live dashboard
    app = FastAPI(title="Talaia API (research prototype)")
    app.state.cohort = None if model is None else CohortForecasts(model, patients)
    forecast_cache: dict[str, dict] = {}
    cache_lock = threading.Lock()

    def _predict_cached(visits: list[dict]) -> dict:
        key = json.dumps(visits, sort_keys=True, separators=(",", ":"))
        with cache_lock:
            hit = forecast_cache.get(key)
        if hit is not None:
            return copy.deepcopy(hit)
        res = model.predict(visits)
        with cache_lock:
            if len(forecast_cache) < 512:
                forecast_cache[key] = copy.deepcopy(res)
        return res

    if model is not None:
        def _warm_cache() -> None:
            for pid, raw_visits in list(patients.items())[:24]:
                try:
                    vs = sorted(copy.deepcopy(raw_visits), key=lambda v: v["visit_day"])
                    for v in vs:
                        v["alsfrs"] = {q: v["alsfrs"].get(q) for q in ALSFRS_ITEMS}
                    if vs and vs[-1].get("days_since_onset") is not None and vs[-1].get("age") is not None:
                        _predict_cached(vs)
                except Exception:
                    continue
        threading.Thread(target=_warm_cache, daemon=True).start()
    links = links or Links()
    for pid, tests in links.tests.items():  # after a restart, put the last real test back on the latest visit
        real = [t for t in tests if not t["synthetic"]]
        if real and pid in patients:
            patients[pid][-1]["sensor"] = real[-1]["sensor"]

    @app.exception_handler(RequestValidationError)
    async def bad_request(_: Request, exc: RequestValidationError) -> JSONResponse:
        # FastAPI echoes the rejected input; NaN/inf there would make the error itself fail as a 500.
        detail = [{"loc": list(e.get("loc", ())), "msg": str(e.get("msg", "invalid"))} for e in exc.errors()]
        return JSONResponse({"detail": detail}, status_code=422)
    app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"],
                       allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?")

    def visits_of(patient_id: str) -> list[dict]:
        if patient_id not in patients:
            raise HTTPException(404, f"unknown patient {patient_id}")
        return patients[patient_id]

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True, "model": "mock" if model is None else f"trained on {model.data}",
                "patients": len(patients)}

    @app.get("/api/patients")
    def list_patients() -> list[dict]:
        return [{"patient_id": pid, "synthetic": v[0]["synthetic"], "n_visits": len(v), "onset": v[0]["onset"]}
                for pid, v in patients.items()]

    @app.get("/api/cohort")
    def cohort(offset: int = Query(0, ge=0)) -> dict:
        """Triage rows from `offset` on; poll until done + failed == total. Does not change the current patient."""
        c = app.state.cohort
        if c is None:
            raise HTTPException(404, "no model: the page forecasts patient by patient")
        c.start()
        done = len(c.rows)
        return {"id": c.id, "total": len(c.patients), "done": done, "failed": c.failed, "rows": c.rows[offset:done]}

    def known(patient_id: str) -> str:
        if patient_id not in patients and patient_id not in links.new:
            raise HTTPException(404, f"unknown patient {patient_id}")
        return patient_id

    @app.get("/api/new-patients")
    def new_patients() -> list[str]:
        return links.new

    @app.post("/api/new-patients")
    def new_patient() -> dict:
        patient_id = links.new_patient()
        return {"patient_id": patient_id, "code": links.make_code(patient_id)}

    @app.delete("/api/patients/{patient_id}")
    def delete_patient(patient_id: str) -> dict:
        """Only patients created for the app: the dataset's patients stay."""
        if known(patient_id) not in links.new:
            raise HTTPException(403, "only patients created for the app can be deleted")
        links.delete(patient_id)
        if latest["patient_id"] == patient_id:
            latest.update(patient_id=None, received_at=None)
        return {"ok": True}

    @app.post("/api/patients/{patient_id}/code")
    def patient_code(patient_id: str) -> dict:
        return {"code": links.make_code(known(patient_id))}

    @app.get("/api/patients/{patient_id}/tests")
    def patient_tests(patient_id: str) -> dict:
        return {"code": links.code_of(known(patient_id)), "tests": links.tests.get(patient_id, [])}

    @app.post("/api/link")
    def link(body: CodeIn) -> dict:
        """The app checks a code the patient typed."""
        if body.code not in links.codes:
            raise HTTPException(404, "unknown code")
        return {"patient_id": links.codes[body.code]}

    @app.get("/api/patients/{patient_id}")
    def get_patient(patient_id: str) -> dict:
        if patient_id in links.new:
            return {"visits": []}
        visits = visits_of(patient_id)
        current["patient_id"] = patient_id
        return {"visits": visits}

    @app.post("/api/forecast")
    def forecast(body: ForecastIn, lang: str = Query("en", pattern="^(en|es|ca)$")) -> dict:
        out = _forecast(body)
        last = max((v.model_dump() for v in body.visits), key=lambda v: v["visit_day"])
        out["guidelines"] = guidelines.checklist(out, last, lang)
        out["drivers"] = explain.localize(out.get("drivers", []), lang)
        if lang != "en":  # fast template notes; POST /api/summary asks Claude
            out |= summaries.template(out, lang)
        return out

    def _forecast(body: ForecastIn) -> dict:
        visits = sorted((v.model_dump() for v in body.visits), key=lambda v: v["visit_day"])
        if not visits:
            raise HTTPException(422, "visits is empty")
        if len({v["patient_id"] for v in visits}) > 1:
            raise HTTPException(422, "visits must belong to one patient")
        for v in visits:
            v["alsfrs"] = {q: v["alsfrs"].get(q) for q in ALSFRS_ITEMS}
        current["patient_id"] = visits[-1]["patient_id"]
        if model is None:
            mock = json.loads((FIXTURES / "forecast_example.json").read_text(encoding="utf-8"))
            return mock | {"patient_id": visits[-1]["patient_id"], "as_of_day": visits[-1]["visit_day"],
                           "model": "mock"}
        if visits[-1]["days_since_onset"] is None or visits[-1]["age"] is None:
            raise HTTPException(422, "age and days_since_onset are required")
        try:
            return _predict_cached(visits)
        except (ValueError, KeyError, TypeError, ZeroDivisionError, OverflowError) as e:
            raise HTTPException(422, f"cannot forecast from these visits: {e}") from e

    @app.post("/api/summary")
    def summary(body: SummaryIn) -> dict:
        if body.lang not in summaries.LANGS:
            raise HTTPException(422, f"lang must be one of {summaries.LANGS}")
        try:
            return summaries.summarize(body.forecast, body.lang)
        except (KeyError, TypeError, AttributeError, ValueError, IndexError) as e:
            raise HTTPException(422, f"not a forecast: {type(e).__name__} {e}") from e

    @app.get("/api/model")
    def model_card() -> dict:
        """Validation numbers written by `python -m core.forecast train` (real PRO-ACT preferred over synthetic)."""
        for name in ("proact", "synth"):
            path = MODELS / f"metrics_{name}.json"
            if path.exists():
                return json.loads(path.read_text(encoding="utf-8"))
        raise HTTPException(404, "no model card yet: run `python -m core.forecast train --data proact` (or synth)")

    @app.get("/api/model/voice")
    def model_voice() -> dict:
        """T254 voice AI on real VOC-ALS (aggregates only): fresh results in data/models win over the fixture."""
        fresh = {m: MODELS / f"voice_ssl_{m}_l6.json" for m in ("hubert", "wav2vec2")}
        if all(path.exists() for path in fresh.values()):
            return {"source": "data/models (python -m core.voice_ssl)",
                    "models": {m: json.loads(path.read_text(encoding="utf-8")) for m, path in fresh.items()}}
        path = FIXTURES / "voice_ssl_voc_als.json"
        if not path.exists():
            raise HTTPException(404, "no voice results: run `python -m core.voice_ssl` on VOC-ALS")
        return json.loads(path.read_text(encoding="utf-8"))

    @app.get("/api/model/figure/{name}")
    def model_figure(name: str):
        path = FIGURES / name
        if not re.fullmatch(r"[a-z0-9_]+\.png", name) or not path.exists():
            raise HTTPException(404, "no such figure")
        return FileResponse(path, media_type="image/png")

    @app.post("/api/sensor")
    def sensor(body: SensorPost) -> dict:
        if body.code is not None and body.code not in links.codes:
            raise HTTPException(404, "unknown code")
        # Without a code (the browser sensor pages) the reading goes to the patient on screen.
        pid = current["patient_id"] if body.code is None else links.codes[body.code]
        reading = body.model_dump(exclude={"code"})
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        if pid not in links.new:
            visits_of(pid)[-1]["sensor"] = reading
        links.add_test(pid, now, reading)
        latest.update(seq=latest["seq"] + 1, patient_id=pid, received_at=now)
        return {"ok": True}

    @app.get("/api/sensor")
    def sensor_latest() -> dict:
        """What the dashboard polls during a live neck test: seq goes up by one with every POST /api/sensor."""
        pid = current["patient_id"] if latest["patient_id"] is None else latest["patient_id"]
        last = patients[pid][-1] if pid in patients else {}
        sensor = links.tests[pid][-1]["sensor"] if pid in links.new and pid in links.tests else last.get("sensor")
        return {"seq": latest["seq"], "patient_id": pid, "visit_day": last.get("visit_day"),
                "sensor": sensor, "received_at": latest["received_at"]}

    return app


def _model_or_none():
    try:
        return load_model()
    except FileNotFoundError:
        return None


def main() -> None:
    import uvicorn

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    app = create_app(_model_or_none(), links=Links(ROOT / "data" / "sensor" / "links.json"))
    if app.state.cohort:
        app.state.cohort.start()  # ready before anyone opens the clinic view
    uvicorn.run(app, host=args.host, port=args.port)


if __name__ == "__main__":
    main()
