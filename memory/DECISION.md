# Decision

**Status: PROPOSED, pending the team vote (decision issue on GitHub). Agents: build the parts below that every option shares.**

## Working title
**ALS Compass**: a forecast that updates at every visit and tells the clinic *what comes first, feeding tube or ventilation, and when*.

## What we build (shared by every option)
1. **Dynamic two-outcome forecast** (the challenge's core): at each visit, from ALSFRS-R items, weight and FVC history, predict
   time to (a) nutritional threshold → gastrostomy window and (b) NIV criteria, with uncertainty, and the probability that
   respiratory decline comes first. Trained/validated on PRO-ACT (real subset when available, synthetic cohort until then).
2. **Clinician dashboard** (web): patient timeline, forecast curves with bands, "act-before" window, what drove the change
   since the last visit (explanations), cohort view. Plain-language summaries for the neurologist and a gentler one for families.
3. **Sensor add-on** (pending vote; default A): NeckSense head-motion test, AirPods where available, webcam fallback,
   features are shown next to the forecast (not model inputs: PRO-ACT has no sensor data; candidate inputs once a cohort has both). 3D head avatar with ghost heads from past visits.
4. **Paper**: short research paper (methods, validation on PRO-ACT, sensor feasibility on ourselves, limitations).

## Demo flow (3 min, DemoFair)
1. Pick a (synthetic) patient → visit 1 forecast. 2. Add visit 2 → forecast moves, explanation shows why.
3. Live: teammate does the neck test → features appear next to the forecast. 4. Show validation numbers + paper.

## Out of scope
Real patient data in the demo, clinical claims beyond "research prototype", native mobile apps unless a Mac+AirPods owner takes it.
