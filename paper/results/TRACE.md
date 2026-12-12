# TRACE: every number in paper/main.tex → its source

Rule: a number may enter the paper only if it is listed here with a source. A source is a results file (produced by a
command in this repo) or a verified reference (`memory/LITERATURE.md`, `paper/refs.bib`). Method parameters we chose
are marked *design*. Last full check: #273 (paper v7, synced after #241), 12 Dec 2026 — verified automatically by `python scripts/audit_numbers.py` (which now checks `paper/main.tex` as well as the four public markdown texts and runs inside `paper/build.mjs` and `pytest`).
#106 (a duplicate ticket for the same VOC-ALS section) was checked against this state: nothing missing.

## Abstract
| number(s) | claim | source |
|---|---|---|
| 9,751 | PRO-ACT patients | T5 |
| 0.85 / 0.83 | AUC at 180 d, nutrition / NIV | T7 |
| 0.81 / 0.78 vs 0.71 / 0.70 | follow-up C-index: updated vs first-visit Cox | T8 (real PRO-ACT table) |
| 0.80 | which-first AUC, all landmark visits | T71 |
| 7 | outcome definitions under which updating still wins | T77 |
| 0.77 | VOC-ALS syllable rate, AUC for impaired swallowing | T98 |

## Introduction and related work (literature)
| number(s) | claim | source |
|---|---|---|
| 50% FVC | PEG risk rises below 50% predicted | miller2009 (LITERATURE.md quote) |
| 263, 116, 0.91 | Lizio cohort sizes and c-index | lizio2026 (quotes) |
| 10% weight loss, FVC 50–60% | gastrostomy triggers | lizio2026 (quotes) |
| FVC ≤ 50% | ventilatory-support threshold | pavey2026 (abstract quote) |
| 13 / 13 | Pancani patients / controls | pancani2017 (abstract quote) |
| 1,224; 153; 102 / 51 | VOC-ALS recordings, participants, ALS / healthy | dubbioso2024 (LITERATURE.md quote; PMC record re-checked via NCBI E-utilities in #105) |
| 376 | passive wearables cohort | gupta2023 (Europe PMC abstract, PASSIVE_MONITORING.md) |

## Data
| number(s) | claim | source |
|---|---|---|
| 9,751; 84,890; 8; 307 (181–429); 38; 57; 62.9%; 6,883 / 1,945 / 923 | cohort description | T5 |
| ±7 days; 65.6%; 49.7% | matching window (*design*), weight / FVC availability | T5 |
| R² = 0.83 | predicted-normal FVC model, CV | T5 |
| 10%; ≤ 2; < 50%; ≤ 3 | proxy definitions (thresholds: literature + *assumed* item cut-offs) | CONTRACT.md, T6, LITERATURE.md |
| 7,916; 455; 412 | event-free at first visit; KM medians (days) | T6, T78 |
| 1,835 (1,030 / 1,098) | already met a proxy at first visit (nutrition / NIV) | T78 |
| 210 vs 552; 318 vs 434 | KM median days, bulbar vs spinal: nutrition; NIV | T78 |
| Figures `flow_proact.png`, `km_events_proact.png` | patient flow, KM by onset | T78 (`python -m core.figures_cohort --data proact`) |
| 2,000 | synthetic cohort size | T4 |
| 102 (20 bulbar) / 51; 8 kHz | VOC-ALS sample used, one visit each | T98 |

## Methods (design parameters)
| number(s) | what | source |
|---|---|---|
| 25% | act-before risk threshold (*design, assumed*) | T7 |
| 80/20 | patient split, seed 2026 | T7 |
| 48; 0.5 / 1.0 | progression-rate rule and its cut-offs (*design, unconfirmed*) | T8 |
| 60 s; 95th percentile; 10° | NeckSense routine and feature definitions (*design*) | T13, sensor/web/features.mjs |
| 14 days; 7 days; 2 of 3 | passive-monitoring baseline, window, alert rule (*design*) | T54, core/passive.py |
| 365 days; 95% | subgroup horizon and interval level | T72 |
| 10 ms; 70 ms; 1,000 | syllable envelope window, minimum onset gap, bootstrap resamples (*design*) | T98, core/vocals.py |
| 7 | outcome definitions in the sensitivity analysis | T77 |

## Results
| number(s) | claim | source |
|---|---|---|
| 1,679 / 1,618 | held-out patients, nutrition / NIV | T7 |
| 0.85 / 0.83 (180 d), 0.83 / 0.83 (365 d) | AUC | T7 |
| 0.166 / 0.171 vs 0.249 / 0.250 | Brier at 365 d vs no-covariate reference | T7 |
| Table 1: 0.57, 0.57, 0.76, 0.73, 0.76, 0.73, 0.56, 0.56, 0.71, 0.70, 0.81, 0.78 | C-index by comparator and visit type | T8 (real PRO-ACT tables) |
| 667 of 1,476; 0.80 (0.77–0.83); 0.77; 54.2% vs 52.0%; 33.1% vs 34.4%; 0.77 | which comes first | T71 |
| 0.76, 0.78, 0.82; 0.73, 0.76, 0.79; 0.84; 0.70; 0.69 vs 0.81 | subgroups | T72 |
| 59 vs 174 °/s; −21.1 vs −17.1; 0.36 vs 0.07; 13.9 vs 20.0 s | sensor features on SYNTHETIC motion | T13 |
| 7; 0.06–0.16 (C-index), 0.06–0.13 (AUC 365); score ≤ 3, 37.5%, 0.69 vs 0.65; 0.87 vs 0.74 | outcome-definition sensitivity | T77 |
| ρ 0.51 (0.34–0.65); ρ 0.45; AUC 0.77 (0.67–0.86); item ≤ 3, 43 of 100; vowel measures abs(ρ) ≤ 0.3 | VOC-ALS voice vs clinical scores (REAL data, exploratory) | T98 |
| 2.0 / 0.6 / 0.3 per person-year at h = 5 / 8 / 12; 15%, 2%/week, 46 days | passive detector on SYNTHETIC data (0.6 = 0.62 rounded) | T54 |

## Discussion
| number(s) | claim | source |
|---|---|---|
| up to 10 percentage points | overstated risk with equal patient weighting | T7 (Choices and limitations) |
| 25% | act-before threshold (design choice); decision curve on real PRO-ACT: 0.047 / 0.051 net-benefit gain at 25% | T7 (*design*), T79 |

Not counted as claims: section and table layout numbers (`Section~3`, `\multicolumn{3}`), the `R^2` exponent.

## Paper v5 (#157)
| number(s) | claim | source |
|---|---|---|
| 0.80 vs 0.72, 0.77 vs 0.69; gain 0.08 (0.07-0.10); AUC180 0.77 / 0.72; 0.69 / 0.64 | model vs straight-line extrapolation | T140 |
| 200 bootstraps; 25%; 180 / 365 days | decision-curve settings | T79 (*design*) |
| 10%, 7%, 50%; 0.047 (0.032-0.059), 0.051 (0.038-0.064); 0.130, 0.121 | net benefit on real PRO-ACT | T79 |
| 874, 717; 18.8%, 8.9%; 120 days; 57.6% vs 29.5% | warning before the first proxy | T113 |

## Honest-numbers update (#172)
| number(s) | claim | source |
|---|---|---|
| -0.01 to 0.00; 0.05 to 0.14; 0, 6, 12 months | model vs current-visit Cox and vs threshold rule, one row per patient | T166 (PRO-ACT table) |
| 0.80 vs 0.82; 0.80 vs 0.86; 807, 454 | Lizio-style refit vs ours | T167 |
| 0.91 | published c-index, not comparable | lizio2026 |
| 0.80; 0.055 vs 0.087 | competing risks with death | T168 |
| 1,431; 78%, 16%; 98 days; 0.79; 28%, 1% | gastrostomy marker | T169 |

## Six questions: organiser labels and censoring (#215)
| number(s) | claim | source |
|---|---|---|
| 29,894 of 84,890 visits; 3,607 of 9,751 patients | original ALSFRS visits without q12; patients never answering q12 | T195 |
| 58% and 80% strictly before, rest at the same visit; 43 and 92 days | our proxy against the organisers' NIV (q12 <= 3) and tube (q3 <= 1) labels | T195 |
| 0.82 (0.80-0.85); 0.67 (0.63-0.70) | forecast C-index for the tube / BiPAP label, first visit | T195 |
| -0.98 vs -0.52; -0.65 vs -0.48, p = 0.052; 16% vs 7%; 180 days | dropouts vs completers: last-2-visit ALSFRS-R slope (points/month), death within 180 d | T196 |
| 90 days; 0.015 (0.011-0.020); 0.006 (0.003-0.011); 0.03; 0.476 to 0.509; 0.508 to 0.536 | steepest fifth of dropouts relabelled as events: C change and mean predicted 365-day risk | T196 |
| 0.001 or less; 43 days; 0.009; 365 days | midpoint / interval-censored dating: C change, median visit gap around events, risk change | T196 |

## Paper v7 (#241, council review)
| number(s) | claim | source |
|---|---|---|
| 1,557 | ALS Natural History Consortium landmark cohort size | schneck2025 (`refs.bib`) |
| 23 hours | ENCALS composite endpoint: NIV > 23 hours/day, tracheostomy or death | westeneng2018 (`refs.bib`) |
| 0.01; 100 | Weibull L2 penalty; subgroup bootstrap resamples | T7, T72 (*design*) |
| 9,459 / 1,579; 9,033 / 1,489 | held-out follow-up landmark rows and patients (nutrition; NIV) | T8 |
| 0.476 vs 0.463; 0.508 vs 0.479; +0.029 (-0.002 to 0.056) | mean predicted vs KM 365-day risk (nutrition; NIV) | T7 |
| Table 1 (`tab:fixed`): 1,327 (574), 1,372 (517), 600 (164); 1,255 (594), 1,272 (509), 573 (161); 0.76, 0.81, 0.84; 0.74, 0.77, 0.79; -0.01 to +0.00; +0.05 to +0.14 | per-patient fixed-landmark C-index at 0 / 6 / 12 mo vs current-visit Cox and threshold rule | T166 (PRO-ACT table) |
| 0.80 to 0.76 (-0.04, -0.05 to -0.03); 0.77 to 0.71 (-0.06, -0.08 to -0.05); 0.76 to 0.74; 0.73 to 0.68 | leakage ablation without event-defining items (all visits; first visit) | T194 |
| 807 of 1,679 (590 lacking predictor, 282 censored before 180 d); +0.020 (0.002–0.041); 454 | Lizio-style refit complete-case counts and first-visit AUC difference | T167 |
| 45%; 351 of 1,476; 90 days | order observed (667/1,476); test patients with recorded death; death window (*design*) | T71, T168 |
| 33.6% and 33.3%; 7.5% and 50% | matched false-warning rates and thresholds (updated vs once-only) | T113 |
| 0.63 (0.54–0.72) | VOC-ALS syllable rate AUC for ALS vs healthy controls | T98 |

## T254 real VOC-ALS speech embeddings (#271 / #279)
| number(s) | claim | source |
|---|---|---|
| 10 repeats; 153 (102 ALS, 51 controls); 16 PCA components | speaker-level 5-fold CV × 10 setup on VOC-ALS | T254 |
| 0.63 to 0.76 (+0.13, +0.04 to +0.25); 0.68 (+0.06, -0.04 to +0.17) | ALS vs healthy AUC: HuBERT base vs syllables; wav2vec 2.0 base vs syllables | T254 (REAL) |
| 45 of 102; 0.79 vs 0.75 (+0.04, -0.05 to +0.13); 0.78 vs 0.75 (+0.03, -0.05 to +0.12) | impaired swallowing within ALS: HuBERT and wav2vec 2.0 vs syllables (no clear gain) | T254 (REAL) |

## T247 real PRO-ACT ML and neural comparators (#272 / #288)
| number(s) | claim | source |
|---|---|---|
| 200 trees; 300 depth-3 trees; 30-day bins to 750 days; 5 visits; 200 bootstraps | RSF, GB-Cox, DeepHit MLP and DeepHit GRU settings (*design*) | T247 |
| Table `tab:ml`: 1,327 (574), 1,372 (517), 600 (164); 1,256 (595), 1,272 (509), 573 (161); nutrition 0.76–0.84, NIV 0.74–0.81 | per-patient C-index on real PRO-ACT across 7 survival models | T247 (REAL PRO-ACT) |
| 0.01 to 0.02; 0.07 to 0.18; 0.77–0.84 / 0.74–0.80 | ML/neural gain over Weibull; carried-forward first-visit Cox drop at 6–12 mo; DeepHit GRU range | T247 (REAL PRO-ACT) |
| 19 models, 34 datasets; 5% weight loss, AUROC 0.75 (12 mo), 0.86 (6 mo update) | neutral survival benchmark; prior ALS gastrostomy ML study | burk2026, weinreich2025 (T247, `refs.bib`) |
