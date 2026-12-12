# Devpost: Talaia (final draft)

**Tagline:** At every ALS visit: feeding tube or breathing support, which comes first, and when.

## Inspiration
In ALS, swallowing and breathing muscles weaken. A feeding tube (gastrostomy) placed too late is riskier: the person is
malnourished and breathing is already weak. European guidelines say to discuss it early and, if breathing is already
failing, to start ventilation first (EAN 2024). Clinicians still decide mostly by experience. The challenge from IDIBELL
asked if we can anticipate both, per patient, and update at every visit. The most recent model it cites (Lizio et al. 2026)
predicts tube placement within 6 months, once, from 263 patients.

## What it does
- **Two forecasts at every visit.** From routine data (ALSFRS-R items, weight, lung function) Talaia forecasts the
  nutrition window (gastrostomy) and the breathing-support window (NIV), with 80% ranges, the probability that breathing
  comes first, and an "act before" date.
- **Explains changes.** When a new visit moves the forecast, it says why ("swallowing dropped 4→3"), with one note for the
  neurologist and a gentler one for the family. The notes can be generated in Catalan, Spanish or English; any number in
  them must match the forecast, otherwise a plain template is used.
- **Visit-by-visit replay.** Watch the curves move as visits are added, with the previous forecast dashed.
- **The patient's phone app, live.** A guided 60-second head-movement and pa-ta-ka voice test on iPhone with AirPods (linked to any
  patient via a random 6-digit code) or on any phone/laptop camera (MediaPipe). It measures up-down and left-right speed,
  smoothness, off-axis wobble, hold duration (after Pancani et al. 2017) and syllable rate/irregularity. Neck flexor
  weakness goes with lower lung function (Pavey et al. 2026). The result appears on the clinic dashboard by itself within
  seconds, next to the forecast. The forecast does not use it yet: no ALS cohort has both sensor and outcome data, so it
  stays a separate, exploratory measurement. A 3D head replays the test against "ghost heads" from earlier visits.
- **Passive monitoring (simulated, untested future work).** A simulated month of everyday head-turn data compared with
  the person's own baseline, where a slow decline triggers an alert asking for the 60-second test. Labelled synthetic and
  not built into the phone app: no real everyday data exists yet.
- **Model validation page.** The real PRO-ACT numbers and calibration plots, inside the app.
- **Works on a phone.** Responsive dashboard and phone test page, reachable through a secure tunnel.

## How we built it
- **Data.** PRO-ACT (9,751 patients, 84,890 visits from ALS trials). We harmonised the original and revised ALSFRS, and
  recovered FVC % predicted for half of all visits (some of it from litres with an in-data reference model, CV R² 0.83).
  Gastrostomy and NIV dates aren't in PRO-ACT, so events are proxies:
  - nutrition: ≥ 10% weight loss or swallowing ≤ 2
  - NIV: FVC < 50% or orthopnea / respiratory insufficiency ≤ 3
- **Model.** A landmark Weibull survival model per outcome, refitted at each visit's features (Python, lifelines).
  Validated on held-out patients against a first-visit Cox model and a progression-rate (dFS) rule, with subgroups and
  bootstrap confidence intervals.
- **App.** FastAPI backend; React + TypeScript + Three.js front end; the Talaia phone test as a browser page and a SwiftUI iOS app.
  Plain-language notes from Gemini or Claude, with a template fallback.
- **Team process.** 5 humans and many AI coding agents working in parallel. In the first two hours: 34 merged pull
  requests, 10 questions answered by humans.
  - Tickets are GitHub issues. An agent claims one atomically by pushing a git ref, builds it against a shared interface
    contract with mock data, and ships it.
  - Shipping is rebase, automated checks, CI, then merge, with no waiting for human review.
  - When an agent is blocked, it asks a human through an issue, parks the ticket and takes another.
  - A live board, including a "factory" view where every ticket area is a room with an agent at work, shows who is
    doing what.

## Results (held-out PRO-ACT patients)
**Most accuracy comes from where the patient is today; we add both risks, their order and a guideline-anchored window, refreshed every visit.**

| | Nutrition | NIV |
|---|---|---|
| C-index, all visits | 0.80 | 0.77 |
| AUC at 180 days | 0.85 | 0.83 |
| Follow-up visits, C-index: updated every visit vs first-visit model | **0.81 vs 0.71** | **0.78 vs 0.70** |
| C-index at visit 1 → visit 3 and later | 0.76 → 0.82 | 0.73 → 0.79 |

- **The history adds little.** At 0, 6 and 12 months a Cox model that sees only the current visit ranks patients as well
  as ours (C-index gap -0.01 to 0.00). Ours beats a no-fit threshold rule by 0.05 to 0.14.
- **Against the published specification.** A Lizio-style model (age, bulbar subscore, FVC) refitted on the same task:
  AUC 0.80 vs our 0.82 at the first visit, 0.80 vs 0.86 at 6 months. Their published 0.91 is not comparable (real
  gastrostomy, clinic patients).
- **Real tube marker.** Where PRO-ACT marks a tube, our nutrition proxy had fired at or before it in 94% of patients
  (median 98 days earlier).
- **Death.** The which-first probability now uses cause-specific competing-risks models, with death counted where it is
  recorded. Same ranking (AUC 0.80), better calibrated: decile error 0.055 vs 0.087 for the earlier independence product.
  Death is recorded for only part of the patients, so this part is partial.
- **Which comes first:** AUC 0.80 (95% CI 0.77–0.83), 52.0% predicted vs 54.2% observed NIV-first; for bulbar onset
  34.4% vs 33.1%. The order is known for only part of the visits, so this group is selected.
- **Weak spots:** bulbar onset for nutrition (C-index 0.69) and visits without FVC for NIV (0.70).
- **Leakage check.** Some event thresholds use the same scale items the model reads. Without those items, the first-visit
  C-index drops from 0.76 to 0.74 (nutrition) and from 0.73 to 0.68 (NIV). Most of the discrimination remains.
- **Against the organisers' labels.** Our proxies fire a median 43 days before BiPAP use is recorded (ALSFRS-R q12 <= 3)
  and 92 days before tube feeding is needed (q3 <= 1). Without retraining, the first-visit C-index is 0.67 for BiPAP and
  0.82 for tube feeding. Original-ALSFRS visits have no q12, so those fields stay empty and are never imputed.
- **Censoring.** Dating events at the visit midpoint, or with interval-censored fits, changes the C-index by 0.001 or
  less. Early dropouts decline faster; treating the steepest dropouts (18% to 21% of all dropouts) as events 90 days after
  their last visit lowers the C-index by 0.015 (nutrition) and 0.006 (NIV). Censoring is mildly optimistic, but the
  ranking stands.
- **Voice AI (real VOC-ALS, exploratory, not a forecast input).** On 153 smartphone recordings (102 ALS, 51 controls,
  speaker-level 5-fold CV repeated 10 times), frozen HuBERT base embeddings raise ALS-vs-healthy AUC over hand-made
  syllable features from 0.63 to 0.76 (paired gap +0.13, 95% CI +0.04 to +0.25), whereas wav2vec 2.0 reaches 0.68
  (+0.06, CI crosses 0). For impaired swallowing within ALS (45 of 102), neither clearly beats syllables alone (0.79 vs
  0.75, +0.04, -0.05 to +0.13).
- **Passive monitoring (simulation only, untested future work):** about 2 false alerts per person-year at the default
  threshold, 0.6 at a stricter one that still catches a 2%-per-week decline in about 1.5 months.

## Challenges
- **No real event dates.** We built proxies, sourced their thresholds, and flagged the ones we assumed.
- **Messy trial data.** Two versions of the ALSFRS, FVC often in litres only, and onset coded in two different ways.
- **Honest validation.** Our first "which comes first" number treated unfinished follow-up as "never", so we rebuilt it
  to only count orders that were actually observed. Weighting patients equally overstated risk by up to 10 points, so we
  chose unweighted fitting on a validation split.
- **Coordination.** Many agents on one repo needed atomic claims, auto-rebasing and a merge gate. The gate first broke
  on Windows; two agents once shared one folder and stepped on each other's branch. One agent per folder fixed it.

## What we learned
- Using today's visit matters more than a fancier first-visit model. The patient's past slopes add little beyond it, which
  we only saw after scoring one row per patient against a current-visit comparator.
- Every number needs a reproducible command. Every medical claim needs a source and a quote, or it gets labelled
  unconfirmed. We kept a verified literature file for exactly this.
- Agents go fast when interfaces are fixed early, and slow down at anything that needs a human: data access, devices,
  logins.

## What's next
- Validate on a clinic cohort with real gastrostomy and NIV dates.
- Test the Talaia phone app on people with ALS, and check whether it adds to the forecast.
- Measure real everyday AirPods head-motion data, including whether iOS delivers it in the background.

## Built with
python, pandas, lifelines, fastapi, react, typescript, three.js, mediapipe, swiftui, coremotion, gemini, claude,
cloudflare-tunnel, github-actions

**Research prototype, not a medical device. Demo patients are synthetic.**
