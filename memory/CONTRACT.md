# Contract: interfaces every ticket builds against

Change it with care: edit, `hk publish memory/CONTRACT.md`, `hk log "contract: ..."`. Build against it with mocks; never wait.

## Layout
```
data/                 raw + processed data, gitignored (data/raw/proact/, data/processed/)
core/                 python package: data loading, cohort, models (uv + requirements.txt)
  core/schema.py      the dataclasses below
  core/synth.py       synthetic cohort → data/processed/synth_visits.parquet (+ fixtures/synth_small.json in git)
  core/forecast.py    fit / predict
api/                  FastAPI server (port 8000) serving the model to the app
app/                  web app (Vite + React + TypeScript + Three.js), port 5173, proxies /api → 8000
sensor/               head-motion capture: sensor/web (webcam, MediaPipe) and sensor/ios (AirPods, optional)
paper/                LaTeX paper; paper/results/T<n>.md one per result; paper/figures/
fixtures/             small JSON samples committed to git, used by app mocks and tests
```

## Visit record (one row per patient visit)
```json
{ "patient_id": "S0001", "synthetic": true, "visit_day": 0,
  "alsfrs": { "q1_speech": 4, "q2_salivation": 4, "q3_swallowing": 4, "q4_handwriting": 3, "q5_cutting": 3,
              "q6_dressing": 3, "q7_turning": 4, "q8_walking": 3, "q9_stairs": 2, "q10_dyspnea": 4,
              "q11_orthopnea": 4, "q12_resp_insufficiency": 4 },
  "alsfrs_total": 42, "weight_kg": 71.2, "weight_baseline_kg": 74.0, "fvc_pct_pred": 82.0,
  "onset": "bulbar|spinal", "age": 61, "sex": "F|M", "days_since_onset": 410,
  "sensor": { "neck_peak_vel_dps": 140.2, "neck_smoothness": -6.1, "neck_offplane_ratio": 0.12, "hold_s": 30.0 } }
```
`sensor` is optional (null when not measured). Missing values are `null`, never 0.
`sensor` may also carry five optional research measures from the NeckSense phone app, `null` when not measured (older
payloads without them stay valid, and the API returns them as `null`): left-right head movement `turn_peak_vel_dps`,
`turn_smoothness`, `turn_offplane_ratio` (same definitions as the `neck_*` fields) and the pa-ta-ka voice test `ddk_rate`
(syllables/s) and `ddk_irregularity` (SD / mean of the gaps), averaged over /pa/ /ta/ /ka/ as in `core/vocals.py`.
Not clinically validated and not inputs to the forecast.

## Phone app link (demo only, not access control)
A patient's code is 6 random digits with no personal data. `POST /api/patients/{id}/code` → `{code}` (same code on
every call); `POST /api/new-patients` → `{patient_id, code}` (`N001`…, no visits); `GET /api/new-patients` → ids; `DELETE /api/patients/{id}` removes one of those (with its code and tests; dataset patients: 403);
`POST /api/link {code}` → `{patient_id}` or 404. `POST /api/sensor` takes an optional `code` next to the `sensor`
fields: the test is saved to that patient (unknown code: 404); without it, to the patient on screen.
`GET /api/patients/{id}/tests` → `{code, tests:[{received_at, synthetic, sensor}]}`, oldest first. Kept in
`data/sensor/links.json` (git-ignored). Seeded history (`scripts/seed_tests.py`) is `synthetic: true`.

## Outcome definitions (initial; the model ticket may refine and must log changes)
- **Nutrition event** (gastrostomy window): first visit with weight loss ≥ 10% from baseline, OR `q3_swallowing` ≤ 2.
- **NIV event**: first visit with `fvc_pct_pred` < 50, OR `q11_orthopnea` ≤ 3 (orthopnea), OR `q12_resp_insufficiency` ≤ 3.
These are proxies (PRO-ACT has no direct dates). Cite the source of each threshold in the paper or mark it `[assumed]`.

## Forecast API
`POST /api/forecast` body: `{ "visits": [Visit, ...] }` (one patient, ordered) →
```json
{ "patient_id": "S0001", "as_of_day": 410,
  "nutrition": { "median_days": 160, "p10_days": 90, "p90_days": 260, "curve": [[0,1.0],[30,0.97], "..."] },
  "niv":       { "median_days": 240, "p10_days": 150, "p90_days": 380, "curve": [[0,1.0], "..."] },
  "p_resp_first": 0.31,
  "act_before_day": 150,
  "drivers": [ { "feature": "q3_swallowing", "change": -1, "effect_days": -45, "text": "Swallowing score dropped 4→3" } ],
  "summary_clinician": "...", "summary_family": "...",
  "model": "landmark-cox-v1", "synthetic_data": true }
```
`curve` = probability of still being event-free at day t from `as_of_day`.
`POST /api/forecast` also returns `guidelines` (not in the fixture): `[{id, fired, title, measured, guideline: {quote, source},
estimate}]` from core/guidelines.py, fired lines first. Quotes are verbatim from memory/LITERATURE.md; `title` and the
labels follow `?lang=`; estimates are labelled as research proxies. Lines are prompts to discuss, not directives.
`GET /api/patients` → `[{patient_id, synthetic, n_visits, onset}]` · `GET /api/patients/{id}` → `{ visits: [Visit] }`
`POST /api/sensor` body: sensor dict → `{ ok: true }` (attaches to the current demo patient's latest visit).
`GET /api/sensor` → `{ seq, patient_id, visit_day, sensor, received_at }`: the latest reading; `seq` goes up by one
with every POST (0 = none yet). The dashboard polls it every 3 s while listening for a live neck test.

## Mocks
`fixtures/forecast_example.json` and `fixtures/patient_example.json` follow this contract exactly; the app uses them
when the API is down (`VITE_MOCK=1`).
