# ALS Compass: jury sheet (one page)

For whoever faces the jury. The 3-minute script and the demo steps are in [DEMO.md](DEMO.md); this sheet is what to
say when they ask. Every number has its source file in `paper/results/`.

## 30-second pitch
"In ALS, the feeding tube is safest before breathing fails, but clinics have no tool that says which need comes first,
and when. ALS Compass reads an ordinary clinic visit (ALSFRS-R, weight, FVC) and forecasts both, with a range, the
chance that breathing comes first, and an act-before date. It updates at every visit. On 9,751 trial patients, updating
beats predicting once, and it improves as visits accumulate. A phone camera adds a 60-second neck test, and in real
recordings a 20-second 'pa-ta-ka' tracked swallowing. Research prototype, not a medical device."

## Numbers (say them this way)
| say | number | source |
|---|---|---|
| patients in PRO-ACT | 9,751 | T5 |
| updating vs once, follow-up visits, C-index | 0.81 vs 0.72 (tube), 0.78 vs 0.70 (breathing) | T8 |
| at the first visit | equal (0.76 / 0.73 both) | T8 |
| gets better with visits, C-index visit 1 → 3+ | 0.76 → 0.82 (tube), 0.73 → 0.79 (breathing) | T72 |
| which comes first, AUC | 0.80 (95% CI 0.77–0.83); 52.0% predicted vs 54.2% observed | T71 |
| beats a straight-line extrapolation of each patient's decline, C-index | +0.08 for both outcomes (0.80 vs 0.72 tube, 0.77 vs 0.69 breathing) | T140 |
| how much warning, when it warns | median 120 days (IQR 70–188) before the first proxy | T113 |
| warned before the event at ~1 in 3 false warnings | 57.7% updated vs 29.5% once-only | T113 |
| 25% threshold, decision curve at 365 days | beats act-for-all and act-for-none from 8% (tube) / 7% (breathing) to 50%; gain at 25% about 0.05 | T79 |
| holds under other outcome definitions | all 7 tried; follow-up gain +0.06 to +0.16 C-index | T77 |
| tube proxy reached sooner with bulbar onset | median 210 vs 552 days | T78 |
| voice (real VOC-ALS, 102 ALS + 51 healthy) | syllable rate vs swallowing ρ 0.51; AUC 0.77 for impaired swallowing | T98 |
| passive alerts (simulated) | 0.6 false alerts / person-year at h = 8; 2%/week decline caught in a median 46 days | T54 |

## Hard questions
1. **"How do you know it works?"** Held-out PRO-ACT patients the model never saw. Updating beats a once-only model at
   follow-up (0.81 vs 0.72) and ties it at the first visit, so the gain is the updating itself (T8).
2. **"PRO-ACT has no tube dates. What are you predicting?"** Proxies: weight loss ≥ 10% or swallowing score ≤ 2; FVC
   < 50% or orthopnea / respiratory insufficiency ≤ 3. Weight and FVC thresholds come from the literature; item cut-offs
   are ours, and the main result holds under all 7 definitions we tried (T6, T77).
3. **"Trial patients aren't clinic patients."** True: younger, slower progression (Zach 2015). That's why the next step
   is external validation on a clinic cohort with real procedure dates (e.g. IDIBELL).
4. **"Why should a neurologist trust 25% as act-before?"** It is a design choice, and the decision curve on real
   PRO-ACT supports it: at 365 days the model beats acting for everyone and for no one from 8% (tube) and 7%
   (breathing) up to 50%. The gain at 25% is small, about 5 more correctly timed conversations per 100 visits (T79).
   For "warn before the next visit" 25% is conservative: it warns 18.8% of patients before the event with 8.9% false
   warnings; 10% warns 46.5% with 25.9% false (T113). The threshold is the clinician's call.
5. **"Where does it fail?"** Bulbar onset for the tube (0.69 vs 0.81 spinal) and missing FVC for breathing (0.70) (T72).
6. **"Is 'which comes first' reliable?"** AUC 0.80 and calibrated on average (T71), but only where the order is known,
   which is a selected group.
7. **"Does the neck test work in ALS?"** Not shown. The features follow Pancani 2017 (ALS vs controls); we checked the
   computation on synthetic motion only (T13). Feasibility runs on ourselves are pending (#80).
8. **"And the voice?"** Real data, but cross-sectional, one centre, Italian, one phone, not corrected for multiple
   comparisons. A signal worth testing, not a predictor; it does not feed the model (T98).
9. **"How is this different from Lizio 2026?"** They predict tube placement within 6 months, once, from one visit
   (263 patients). We forecast both outcomes as curves, update each visit and give which-comes-first.
10. **"Couldn't a doctor just extend the line?"** We tested exactly that: each patient's own decline extended in a
    straight line to the threshold. The model ranks patients better, C-index 0.80 vs 0.72 (tube) and 0.77 vs 0.69
    (breathing), +0.08 (95% CI 0.07–0.10) for both, and gives a probability, which a line can't (T140).
11. **"How much warning does it give?"** When it warns, a median of 120 days (about 4 months, IQR 70–188) before the
    first proxy event. At about 1 false warning in 3 event-free patients, the updated forecast warns 57.7% of
    patients in time against 29.5% for a once-only forecast (T113).
12. **"Privacy?"** The demo uses only synthetic patients, always labelled. PRO-ACT stays on one laptop, never in git.
    Audio and video in the phone tests never leave the browser except four summary numbers for the neck test.

## Never claim
- That it is a diagnostic or medical device, or that it is validated for clinical use.
- That it predicts real gastrostomy or NIV dates (it predicts proxies).
- Any number from the synthetic cohort as evidence (synthetic C-index 0.87 is a pipeline check, T7).
- That the neck test, passive monitoring or voice measure predicts anything in ALS.
- That 25% is the only right threshold: the decision curve supports it, but it is a trade-off the clinician sets.
- "AI-powered", "revolutionary", or a number you can't point to in this table.
