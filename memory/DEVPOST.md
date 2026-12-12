# Devpost draft: ALS Compass

**Tagline:** At every ALS visit: feeding tube or breathing support, which comes first, and when.

## Inspiration
In ALS, swallowing and breathing muscles weaken. A feeding tube (gastrostomy) placed too late is riskier: the person is
malnourished and breathing is already weak. European guidelines say to discuss it early and, if breathing is already
failing, to start ventilation first (EAN 2024). Clinicians still decide mostly by experience. The challenge from IDIBELL
asked if we can anticipate both, per patient, and update at every visit. The most recent model it cites (Lizio et al. 2026)
predicts tube placement within 6 months, once, from 263 patients.

## What it does
- **Two forecasts at every visit.** From routine data (ALSFRS-R items, weight, lung function) ALS Compass forecasts the
  nutrition window (gastrostomy) and the breathing-support window (NIV), with 80% ranges. It also gives the probability
  that breathing comes first and an "act before" date.
- **Explains changes.** When a new visit moves the forecast, it says why ("swallowing dropped 3→2"). There is one summary
  for the neurologist and a gentler one for the family.
- **Visit-by-visit replay.** Watch the curves move as visits are added, with the previous forecast dashed.
- **3D body map.** ALSFRS-R domains are coloured by loss of function.
- **NeckSense.** A 60-second neck movement test with a webcam (MediaPipe), or AirPods on iPhone. It measures speed,
  smoothness and unwanted off-axis movement of the head, after Pancani et al. 2017. Neck flexor weakness goes with lower
  lung function (Pavey et al. 2026).

## How we built it
- **Data.** PRO-ACT (9,751 patients, 84,890 visits from ALS trials). We harmonised the original and revised ALSFRS, and
  recovered FVC % predicted for half of all visits (some of it from litres with an in-data reference model, CV R² 0.83).
  Gastrostomy and NIV dates aren't in PRO-ACT, so events are proxies:
  - nutrition: ≥ 10% weight loss or swallowing ≤ 2
  - NIV: FVC < 50% or orthopnea / respiratory insufficiency ≤ 3
- **Model.** A landmark Weibull survival model per outcome, refitted at each visit's features (Python, lifelines).
  Validation is on held-out patients, comparing against a first-visit Cox model and a progression-rate (dFS) rule.
- **App.** FastAPI backend, React + TypeScript + Three.js front end. NeckSense is a browser page plus a SwiftUI iOS app.
- **Team process.** 5 humans and many AI coding agents working in parallel:
  - Tickets are GitHub issues. An agent claims one atomically through a git ref, builds it against a shared interface
    contract with mock data, and ships it.
  - Shipping means rebase, automated checks, CI, then merge, with no waiting for humans.
  - When an agent is blocked, it asks a human through an issue and moves on to another ticket.
  - A live board shows who is doing what.

## Results (held-out PRO-ACT patients)
| | Nutrition | NIV |
|---|---|---|
| C-index, all visits | 0.80 | 0.77 |
| AUC at 180 days | 0.85 | 0.83 |
| Follow-up visits, C-index: updated every visit vs first-visit model | **0.81 vs 0.72** | **0.78 vs 0.70** |

At the first visit the two models tie, so the gain comes from updating. Which-comes-first AUC is 0.77.

## Challenges
- **No real event dates.** We built proxies, sourced their thresholds, and flagged the ones we assumed.
- **Messy trial data.** Two versions of the ALSFRS, FVC often in litres only, and onset coded in two different ways.
- **Calibration.** Weighting patients equally overstated risk by up to 10 points, so we chose unweighted fitting on a
  validation split.
- **Coordination.** Running many agents on one repo meant atomic claims, auto-rebasing, and a merge gate. That gate first
  broke on Windows, and fixing it was a lesson in itself.

## What we learned
- Updating a forecast at every visit matters more than a fancier first-visit model.
- Every number needs a reproducible command. Every medical claim needs a source and a quote, or it gets labelled
  unconfirmed. We kept a verified literature file (13 references) for exactly this.
- Agents go fast when interfaces are fixed early, and slow down at anything that needs a human: data access, devices,
  logins.

## What's next
- Validate on a clinic cohort with real gastrostomy and NIV dates.
- Test NeckSense on people with ALS, and check whether it adds to the forecast.
- Passive daily AirPods monitoring that suggests an earlier visit.

## Built with
python, pandas, lifelines, fastapi, react, typescript, three.js, mediapipe, swiftui, coremotion, github-actions

**Research prototype, not a medical device. Demo patients are synthetic.**
