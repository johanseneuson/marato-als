# TRIPOD+AI checklist (Collins 2024, BMJ 385:e078378, doi 10.1136/bmj-2023-078378)

Item topics paraphrased; check numbering against Collins et al. 2024 before citing item numbers.

Status of `paper/main.tex` (section numbers as in the paper). Item wording is shortened; the full checklist is in the
reference. "Not done" is stated plainly. Results numbers live in `paper/results/T<n>.md`.

| Topic | Where / status |
|---|---|
| Title: development, prediction model, target population, outcome | Title (outcomes and ALS named; "development and validation" not stated, internal validation only) |
| Abstract | Abstract; not structured per TRIPOD+AI for abstracts |
| Background, rationale, existing models | Introduction, Related work |
| Aims: development, intended use and users | Introduction (research prototype); no clinical use claimed |
| Data sources, dates | Data (PRO-ACT export). Calendar dates: not available, times are relative to trial start |
| Setting, eligibility | Data; trial participants only, see Six questions (2) |
| Outcome definition, blinding | Outcome definitions (proxies, assumed cut-offs). Blinding of assessors: not applicable |
| Predictors | Dynamic forecasting (features list) |
| Sample size | Data (9,751 patients; flow figure). No formal sample-size calculation: not done |
| Missing data | Data (weight and FVC matched within 7 days; FVC percent predicted partly model-estimated); subgroup by FVC source in Results |
| Analytical methods, hyperparameters | Dynamic forecasting (Weibull AFT per outcome); code in `core/`; hyperparameters: Weibull AFT, penalizer 0.01, features in `features()` in `core/forecast.py` |
| Class imbalance | Not applicable (time-to-event) |
| Fairness (subgroups) | Subgroups by onset site, visit number, FVC source. Sex and age subgroups: not done |
| Model output | Event-free curves; "act before" day at 25% (design choice) |
| Training vs evaluation | 80/20 split by patient; features from the landmark visit and earlier (Six questions, 5) |
| Ethics, patient involvement | Not done; public de-identified data (PRO-ACT, VOC-ALS), no patient involvement |
| Open science: protocol, data, code | Code in the repository; PRO-ACT needs registration, not redistributed. Protocol or registration: not done |
| Participant flow, event counts | Data and Figure 1 (flow) |
| Participant characteristics | Data (age, sex, onset, ALSFRS-R). No full table by train/test: not done |
| Model development and specification | Dynamic forecasting; coefficients: not tabulated in the paper |
| Performance with CIs | Results (C-index, AUC, Brier; patient bootstrap intervals) |
| Calibration | Figure 3 (calibration); decile error in `paper/results/T168.md`; calibration slope/intercept: not done |
| Clinical usefulness | Decision curves and warning time (Results) |
| Subgroup and sensitivity | Subgroups; 7 outcome definitions; leakage ablation (`paper/results/T194.md`) |
| Model updates / external validation | Not done; internal split only. Temporal validation impossible in PRO-ACT |
| Interpretation | Discussion and limitations |
| Limitations, bias, generalisability | Discussion and limitations; Six questions (2, 6) |
| Intended use, implementation, handling poor-quality data | Research prototype, not a medical device; poor-quality or missing inputs: not done beyond missing-FVC subgroup |

Open items for the paper skill: censoring check (T196) and organiser-label check (T195), when merged.
