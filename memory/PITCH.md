# ALS Compass: jury sheet (one page)

For whoever faces the jury. The 3-minute script and the demo steps are in [DEMO.md](DEMO.md); this sheet is what to
say when they ask. Every number has its source file in `paper/results/`.

## 30-second pitch
"In ALS, the feeding tube is safest before breathing fails, but clinics have no tool that says which need comes first,
and when. ALS Compass reads an ordinary clinic visit (ALSFRS-R, weight, FVC) and forecasts both, with a range, the
chance that breathing comes first, and an act-before date. Tested on 9,751 trial patients: most accuracy comes from
where the patient is today; we add both risks, their order and a guideline-anchored window, refreshed every visit. A phone camera adds a 60-second neck test, and in real
recordings a 20-second 'pa-ta-ka' tracked swallowing. Research prototype, not a medical device."

## Numbers (say them this way)
| say | number | source |
|---|---|---|
| patients in PRO-ACT | 9,751 | T5 |
| current visit alone (Cox, no history) vs our model, at 0 / 6 / 12 months | same ranking: C-index gap -0.01 to 0.00 | T166 |
| Lizio-style model vs ours, same 6-month task | AUC 0.80 vs 0.82 at first visit, 0.80 vs 0.86 at 6 months | T167 |
| which-first with death as a competing risk | same AUC 0.80; calibration error 0.055 vs 0.087 for independence (now the forecaster default; retrain on demo laptop) | T168 |
| real tube marker: proxy at or before the first visit with a tube | 94% (median 98 days earlier); C-index 0.79 from visit 1 | T169 |
| our proxy against the organisers' labels (BiPAP use q12 ≤ 3, tube need q3 ≤ 1) | proxy fires a median 43 days before BiPAP use and 92 days before tube need; forecast C-index at the first visit 0.67 (BiPAP) and 0.82 (tube) | T195 |
| original ALSFRS visits (no q12) | 29,894 of 84,890 visits; 3,607 of 9,751 patients never answer q12; left empty, never imputed as 0 | T195 |
| leakage check: without event-defining items, first-visit C-index | 0.74 vs 0.76 (tube, -0.02), 0.68 vs 0.73 (breathing, -0.06) | T194 |
| updating vs once, follow-up visits, C-index | 0.81 vs 0.71 (tube), 0.78 vs 0.70 (breathing) | T8 |
| at the first visit | equal (0.76 / 0.73 both) | T8 |
| gets better with visits, C-index visit 1 → 3+ | 0.76 → 0.82 (tube), 0.73 → 0.79 (breathing) | T72 |
| which comes first, AUC | 0.80 (95% CI 0.77–0.83); 52.0% predicted vs 54.2% observed | T71 |
| beats a straight-line extrapolation of each patient's decline, C-index | +0.08 for both outcomes (0.80 vs 0.72 tube, 0.77 vs 0.69 breathing) | T140 |
| how much warning, when it warns | median 120 days (IQR 70–188) before the first proxy | T113 |
| warned before the event at ~1 in 3 false warnings | 57.6% updated vs 29.5% once-only | T113 |
| 25% threshold, decision curve at 365 days | beats act-for-all and act-for-none from 8% (tube) / 7% (breathing) to 50%; gain at 25% about 0.05 | T79 |
| holds under other outcome definitions | all 7 tried; follow-up gain +0.06 to +0.16 C-index | T77 |
| tube proxy reached sooner with bulbar onset | median 210 vs 552 days | T78 |
| voice (real VOC-ALS, 102 ALS + 51 healthy) | syllable rate vs swallowing ρ 0.51; AUC 0.77 for impaired swallowing | T98 |
| voice AI: frozen HuBERT embeddings vs syllables (real VOC-ALS, speaker-level CV) | ALS vs healthy AUC 0.76 vs 0.63 (gap +0.13, CI +0.04 to +0.25); wav2vec 2.0 0.68 (+0.06, crosses 0); impaired swallowing (45 of 102) no clear gain (0.79 vs 0.75, +0.04, -0.05 to +0.13) | T254 |
| passive alerts (simulated, untested future work) | 0.6 false alerts / person-year at h = 8; 2%/week decline caught in a median 46 days | T54 |

## Hard questions
1. **"How do you know it works?"** Held-out PRO-ACT patients the model never saw. Forecasting from the latest visit beats a once-only
   model at follow-up (0.81 vs 0.71) and ties it at the first visit (T8). The history adds nothing we can measure (T166).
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
7. **"Does the neck test work in ALS?"** Not shown on patients. The NeckSense iOS app (6-digit patient code, guided
   up-down and left-right head movement with AirPods plus a pa-ta-ka voice step) and webcam fallback compute features
   after Pancani 2017; we verified the math on synthetic motion only (T13), with no real patient feasibility runs yet.
   Passive daily AirPods monitoring was dropped for the app and remains simulated, untested future work (T54).
8. **"And the voice?"** Real VOC-ALS data (153 subjects: 102 ALS, 51 controls), exploratory only and not a model input.
   Syllable rate tracks swallowing (ρ 0.51, AUC 0.77, T98). With speaker-level 5-fold CV repeated 10 times, frozen HuBERT
   base embeddings beat syllable features for ALS vs healthy (AUC 0.76 vs 0.63, paired gap +0.13, 95% CI +0.04 to +0.25),
   whereas wav2vec 2.0 does not (0.68, +0.06, -0.04 to +0.17); for impaired swallowing (45 of 102) neither beats syllables
   clearly (0.79 vs 0.75, +0.04, -0.05 to +0.13, T254). Cross-sectional, one centre, Italian, 8 kHz phone audio.
9. **"How is this different from Lizio 2026?"** They predict tube placement within 6 months from one visit
   (263 patients). We forecast both outcomes as curves and give which-comes-first.
10. **"Couldn't a doctor just extend the line?"** We tested exactly that: each patient's own decline extended in a
    straight line to the threshold. The model ranks patients better, C-index 0.80 vs 0.72 (tube) and 0.77 vs 0.69
    (breathing), +0.08 (95% CI 0.07–0.10) for both, and gives a probability, which a line can't (T140).
11. **"How much warning does it give?"** When it warns, a median of 120 days (about 4 months, IQR 70–188) before the
    first proxy event. At about 1 false warning in 3 event-free patients, the updated forecast warns 57.6% of
    patients in time against 29.5% for a once-only forecast (T113).
12. **"Privacy?"** The demo uses only synthetic patients, always labelled. PRO-ACT stays on one laptop, never in git.
    Audio and video in the phone tests never leave the browser except four summary numbers for the neck test.

13. **"What does the current visit alone give you?"** Nearly everything. A Cox model that sees only today's visit ranks
    patients as well as ours at 0, 6 and 12 months (C-index gap -0.01 to 0.00, T166). Ours beats a no-fit threshold rule
    by 0.05 to 0.14. What we add is both risks, their order and a window, refreshed every visit.
14. **"Did you reproduce Lizio?"** The specification, not their coefficients: age, bulbar subscore and FVC, refitted on
    PRO-ACT for our proxy. AUC 0.80 against our 0.82 at the first visit and 0.86 at 6 months (T167). Their 0.91 is for
    real gastrostomy in clinic patients, so it is not comparable.
15. **"Does which-first ignore death?"** Not anymore: `core/forecast.py` now uses cause-specific competing-risks models
    with PRO-ACT's death form when present (retrain needed on the demo laptop). Same ranking (AUC 0.80) and better
    calibrated than independence (decile error 0.055 vs 0.087), though death records cover only part of PRO-ACT (T168).
16. **"How do your proxies compare with real tubes?"** PRO-ACT marks a questionnaire version "with gastrostomy". Among
    1,431 patients first seen with it during follow-up, the proxy fired at or before that visit in 94%, a median of 98
    days earlier. It is not specific: only 28% of those reaching the proxy had a tube recorded (T169).
17. **"How do your proxies compare with the organisers' labels?"** Their labels are BiPAP use (respiratory
    insufficiency item q12 ≤ 3) and tube need (swallowing item q3 ≤ 1). Our proxies are looser, so they fire first: a
    median 43 days before BiPAP use and 92 days before tube need, in patients whose label appears after their first
    visit. Without retraining, the forecast ranks who reaches tube need well (C-index 0.82 from the first visit) and who
    reaches BiPAP use only moderately (0.67). BiPAP use also depends on local practice and access, which the model
    never sees (T195).
18. **"How do you handle the original ALSFRS visits, which have no q12?"** We never fill them in. 29,894 of 84,890 visits
    use the original scale, so q11 and q12 stay empty there, not 0 and not imputed. 3,607 of 9,751 patients never answer
    q12: they are left out of the BiPAP label check, and for them the NIV proxy can fire only through FVC (T195).

## Six questions (IDIBELL) and Belanche's four

### IDIBELL's six questions (Dr. Caravaca)
1. **Time zero:** Each clinic visit is its own time zero (landmarking): we predict days from *today's visit* while the
   patient is still event-free, handling delayed entry implicitly by conditioning on at-risk status at that visit, with
   time since onset as a covariate (T7, T166).
2. **Who is missing (left truncation, trial selection):** 1,835 of 9,751 PRO-ACT patients already met a proxy at first
   visit and are excluded from that risk set (7,916 event-free for both, T78), and trial participants are younger and
   more spinal than clinic cohorts (median age 57, 62.9% male, 6,883 spinal vs 1,945 bulbar, T5). **Not solved:**
   external validation on a clinic cohort — forecasts are likely too late for unselected clinic patients.
3. **Censoring and competing risks:** Individual survival curves assume non-informative right censoring; which-first
   uses cause-specific competing-risks models with death where recorded (same AUC 0.80, decile error 0.055 vs 0.087;
   351 of 1,476 test patients have a recorded death date, 160 death-first rows of 8,898, T168). Interval
   censoring (events dated at the qualifying visit rather than between visits) is negligible: dating at the midpoint or
   fitting an interval-censored model changes the C-index by 0.001 or less. Informative dropout is real but mild:
   patients who leave early decline faster (nutrition slope -0.98 vs -0.52 points/month), and treating the steepest
   fifth as events lowers the C-index by 0.015 (nutrition) and 0.006 (NIV), so our forecasts are, if anything, slightly
   low-risk (T196). **Not solved:** incomplete death capture across trials; the dropout rule is assumed.
4. **Need vs decision:** The nutrition proxy tracks clinical *need* (weight loss ≥ 10% or swallowing ≤ 2) and fired at
   or before a recorded tube visit (`Q5b`) in 94% of 1,431 patients (median 98 days earlier), though only 28.2% of
   proxy-positive patients had a tube recorded (T169). The NIV proxy mixes *need* (FVC < 50%, orthopnea ≤ 3) with
   *decision* (`q12_resp_insufficiency` ≤ 3, reflecting BiPAP use). Against the organisers' labels, our proxy fires a
   median 43 days before BiPAP use and 92 days before tube need (swallowing ≤ 1), with first-visit C-index 0.67 and 0.82;
   original-ALSFRS visits have no q12 and stay empty, never 0 (29,894 visits, 3,607 patients, T195). **Not solved:** real procedure dates (absent from
   PRO-ACT).
5. **Split by patient and no future info:** Strict patient-level 80/20 split (seed 2026: 7,801 train / 1,950 test, T78),
   and every landmark feature uses only that visit and earlier visits (T7, T166). One minor optimism disclosed in T7:
   unweighted fitting was spotted on the test split before being confirmed on a training-only validation split.
6. **Calibration and use outside PRO-ACT:** Internal held-out calibration curves and 365-day Brier scores are reported
   (0.166 vs 0.249 no-model reference for nutrition, 0.171 vs 0.250 for NIV, T7; competing-risks 365 d decile error
   0.017 nutrition / 0.030 NIV, T168). **Not solved:** temporal validation (PRO-ACT has relative trial days, no calendar
   dates) and external validation outside PRO-ACT.

### Belanche's four pitfalls (Lluís Belanche, jury)
1. **Resampling and split hygiene:** Held-out patient-level 80/20 split (seed 2026) with 100–200 patient-level cluster
   bootstrap resamples for all 95% CIs (T71, T72, T166, T194), plus one-row-per-patient fixed landmarks at 0, 6 and 12
   months so pooled visits cannot inflate C-index (T166). **Not solved:** repeated K-fold CV across the full model
   pipeline (only the FVC normal equation used 5-fold patient CV, R² 0.83, T5).
2. **Leakage from event-defining items:** No future information enters any feature, and rows already past the threshold
   are excluded; removing every event-defining item and slope lowers first-visit C-index from 0.76 to 0.74 (−0.02, 95%
   CI −0.03 to −0.01) for nutrition and from 0.73 to 0.68 (−0.06, −0.07 to −0.04) for NIV (all visits: 0.80→0.76 and
   0.77→0.71, T194). Most discrimination remains, though breathing leans more on FVC and respiratory items.
3. **Calibration (beyond AUC):** Reported via IPCW Brier at 180/365 d (0.126/0.166 nutrition, 0.141/0.171 NIV, T7),
   decile calibration plots (`calibration_proact.png` T7, `order_calibration_proact.png` T71), Aalen-Johansen
   competing-risks decile error (0.055 for `p_resp_first`, 0.017/0.030 at 365 d, T168), and real PRO-ACT decision curves
   (365 d gain at 25%: +0.047 nutrition, +0.051 NIV, T79).
4. **Missing data:** Missing entries stay `null` (never 0) and are imputed with training medians plus an explicit
   `fvc_missing` flag; FVC is present on 49.7% of visits and missingness is a measured weak spot (NIV C-index 0.70 when
   missing vs 0.79 recorded and 0.84 when model-estimated from litres via 5-fold CV R² 0.83 / MAE 0.24 L, T5, T72).
   **Not solved:** multiple imputation and informative-missingness modelling.

## Never claim
- That using the patient's history or trajectory makes the forecast more accurate (T166 says it does not).
- That it is a diagnostic or medical device, or that it is validated for clinical use.
- That it predicts real gastrostomy or NIV dates (it predicts proxies).
- Any number from the synthetic cohort as evidence (synthetic C-index 0.87 is a pipeline check, T7).
- That the neck test, passive monitoring or voice measure predicts anything in ALS.
- That 25% is the only right threshold: the decision curve supports it, but it is a trade-off the clinician sets.
- "AI-powered", "revolutionary", or a number you can't point to in this table.
