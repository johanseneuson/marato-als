# Talaia · bitsxLaMarató 2026

**At every ALS clinic visit: feeding tube or breathing support, which comes first, and when.**

Challenge by IDIBELL: *"Menjar i respirar amb seguretat: quan és el moment de la gastrostomia en l'ELA?"*
Members: Johan Sené, Iker Rodríguez, Gussem Yahia-Cheik, Joan Gimbert
From routine visit data (ALSFRS-R, weight, lung function), Talaia forecasts two windows: when nutrition crosses the
threshold for a gastrostomy, and when breathing meets the criteria for non-invasive ventilation. Each comes with an
80% range and the chance that breathing comes first. The forecast is updated at every visit, and the page explains
what moved it. A short neck and voice test on a phone sends its result to the clinic screen; it is shown next to the
forecast but is not a model input.

Live demo: https://talaia-ego.pages.dev (synthetic patients, forecasts precomputed with the trained model).

## Results (PRO-ACT, held-out patients)
- Trained and tested on PRO-ACT: 9,751 patients, 84,890 visits, patient-level 80/20 split.
- Updating at every visit beats a once-only model: C-index 0.81 vs 0.71 for nutrition and 0.78 vs 0.70 for breathing.
  Which comes first: AUC 0.80 (95% CI 0.77–0.83). `python -m core.forecast train --data proact`,
  `python -m core.baseline --data proact`.
- Gradient-boosted Cox, random survival forest and DeepHit gain at most +0.02 C-index over the Weibull model.
  `python -m core.ml_benchmark --data proact`.
- Voice (VOC-ALS, real recordings, exploratory): a self-supervised speech model (HuBERT) separates ALS from healthy
  speakers better than hand-made syllable features (AUC 0.76 vs 0.63). `python -m core.voice_ssl --model hubert`.
  The app's voice test uses only the syllable features.

Limits: the outcomes are proxies built from scores (PRO-ACT has no gastrostomy or ventilation dates), the cohort comes
from clinical trials, and the phone tests have not been validated in patients. Research prototype, not a medical device.

## Run it
Needs Node 18+ and Python 3.11+ (`uv venv && uv pip install -r requirements.txt`).
```bash
node scripts/dev.mjs           # API on :8000, app on http://localhost:5173, neck test at /necksense/
node scripts/check.mjs         # syntax, Python tests, web build (also runs in CI)
node scripts/demo_check.mjs    # checks the running stack end to end
```
Real data stays in `data/` (git-ignored). Without it, everything runs on the synthetic cohort
(`python -m core.synth`). Figures from the analysis scripts go to `data/figures/`. Research extras:
`uv pip install -r requirements-ml.txt`.

## Layout
| Folder | What |
|---|---|
| `core/` | data loading, outcome definitions, forecast model, evaluations, voice analysis |
| `api/` | FastAPI server for the app and the phone |
| `app/` | web app (Vite, React, Three.js) |
| `sensor/web` | browser neck and voice test (MediaPipe) |
| `sensor/ios` | iPhone app (NeckSense): AirPods head motion and voice test |
| `docs/` | data and API interfaces, literature notes with verified quotes |
| `fixtures/` | small synthetic samples used by the app and tests |
| `tests/` | pytest suite |
