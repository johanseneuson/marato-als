# TRIPOD+AI checklist (Collins 2024, BMJ 385:e078378, doi 10.1136/bmj-2023-078378)

Status of `paper/main.tex` (section numbers as in the paper). Item wording is shortened; the full checklist is in the
reference. "Not done" is stated plainly. Results numbers live in `paper/results/T<n>.md`.

| Item | Topic | Where / status |
|---|---|---|
| 1 | Title: development, prediction model, target population, outcome | Title (outcomes and ALS named; "development and validation" not stated, internal validation only) |
| 2 | Abstract | Abstract; not structured per TRIPOD+AI for abstracts |
| 3 | Background, rationale, existing models | Introduction, Related work |
| 4 | Aims: development, intended use and users | Introduction (research prototype); no clinical use claimed |
| 5 | Data sources, dates | Data (PRO-ACT export). Calendar dates: not available, times are relative to trial start |
| 6 | Setting, eligibility | Data; trial participants only, see Six questions (2) |
| 7 | Outcome definition, blinding | Outcome definitions (proxies, assumed cut-offs). Blinding of assessors: not applicable |
| 8 | Predictors | Dynamic forecasting (features list) |
| 9 | Sample size | Data (9,751 patients; flow figure). No formal sample-size calculation: not done |
| 10 | Missing data | Data (weight and FVC matched within 7 days; FVC percent predicted partly model-estimated); subgroup by FVC source in Results |
| 11 | Analytical methods, hyperparameters | Dynamic forecasting (Weibull AFT per outcome); code in `core/`; hyperparameter tuning details: see `paper/results/T7.md` |
| 12 | Class imbalance | Not applicable (time-to-event) |
| 13 | Fairness (subgroups) | Subgroups by onset site, visit number, FVC source. Sex and age subgroups: not done |
| 14 | Model output | Event-free curves; "act before" day at 25% (design choice) |
| 15 | Training vs evaluation | 80/20 split by patient; features from the landmark visit and earlier (Six questions, 5) |
| 16 | Ethics, patient involvement | Not done; public de-identified data (PRO-ACT, VOC-ALS), no patient involvement |
| 17 | Open science: protocol, data, code | Code in the repository; PRO-ACT needs registration, not redistributed. Protocol or registration: not done |
| 18 | Participant flow, event counts | Data and Figure 1 (flow) |
| 19 | Participant characteristics | Data (age, sex, onset, ALSFRS-R). No full table by train/test: not done |
| 20 | Model development and specification | Dynamic forecasting; coefficients: not tabulated in the paper |
| 21 | Performance with CIs | Results (C-index, AUC, Brier; patient bootstrap intervals) |
| 22 | Calibration | Figure 3 (calibration); decile error in `paper/results/T168.md`; calibration slope/intercept: not done |
| 23 | Clinical usefulness | Decision curves and warning time (Results) |
| 24 | Subgroup and sensitivity | Subgroups; 7 outcome definitions; leakage ablation (`paper/results/T194.md`) |
| 25 | Model updates / external validation | Not done; internal split only. Temporal validation impossible in PRO-ACT |
| 26 | Interpretation | Discussion and limitations |
| 27 | Limitations, bias, generalisability | Discussion and limitations; Six questions (2, 6) |
| 28 | Intended use, implementation, handling poor-quality data | Research prototype, not a medical device; poor-quality or missing inputs: not done beyond missing-FVC subgroup |

Open items for the paper skill: censoring check (T196) and organiser-label check (T195), when merged.
