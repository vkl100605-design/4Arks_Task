# LeadScore evaluation

**CatBoost is the primary scorer for the admissions queue.** It had the highest average precision on validation (0.7664) and on the 300 held-out enquiries (0.7557). Average precision measures how well eventual enrolments concentrate near the top of a ranked list. Logistic regression had higher accuracy and F1 at its validation-selected threshold. The small difference in ranking is descriptive and comes from one synthetic test split.

## Data and timing

The supplied synthetic CSV contains 2,000 unique enquiry IDs, 1,142 joined outcomes and 858 non-enrolments. It has five predictors: course, source, location, response time in minutes and completed follow-up count. There are five courses, six sources and six locations. Observed response times span 2 to 924 minutes and follow-up counts range from zero to six. The ID and target are excluded from the feature matrix.

The supplied file is the source of record. Its original generation code, label formula and event timestamps were not supplied. The repository includes an illustrative seeded generator that samples categorical distributions, lognormal response times and capped Poisson follow-ups. A noisy logit depends on course, source, log response time and follow-up count, with diminishing returns beyond three follow-ups. A Bernoulli draw assigns the outcome. That generator produces another synthetic sample. The submitted results use the supplied CSV. Its SHA-256 is recorded in [results.json](artifacts/comparison/results.json).

A score is requested after the initial response, using only contacts completed by that moment. The form and API make this timing explicit. The CSV's count alone cannot establish when each contact happened. Historical leakage from later follow-ups therefore remains unverified. For real data, freeze an as-of timestamp, reconstruct the contact history up to that instant, and measure enrolment over a defined later window. Future planned contacts and final lifetime counts would leak information.

## Evaluation design

All models used the same stratified 1,400/300/300 split with seed 412. Training rows fitted model parameters and learned preprocessing. Validation average precision selected the tree settings. Each binary classification threshold maximised validation F1 on a 0.05 to 0.95 grid in 0.01 increments. The test set was used for reporting and has been seen in earlier comparisons. The constant positive-class prevalence on test is 57.0%, a useful reference for average precision.

CatBoost uses 240 iterations, depth 2, learning rate 0.05, a binary log-loss objective, native categorical inputs with a one-hot cutoff of six, and a non-increasing constraint on response time. Follow-ups are unconstrained. After evaluation, the selected model for each algorithm was refitted on all 2,000 rows. The dashboard uses the full-data CatBoost fit. The performance table, calibration, policy checks and case records describe the evaluation model; measuring the deployed fit independently requires new labelled data.

| Model | Threshold | Val. AP | Test accuracy | Precision | Recall | F1 | Average precision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CatBoost | 0.32 | 0.7664 | 0.6500 | 0.6213 | 0.9883 | 0.7630 | 0.7557 |
| Logistic regression | 0.34 | 0.7470 | 0.6733 | 0.6431 | 0.9591 | 0.7700 | 0.7446 |
| XGBoost | 0.33 | 0.7642 | 0.6267 | 0.6065 | 0.9825 | 0.7500 | 0.7429 |
| Random Forest | 0.21 | 0.7299 | 0.6167 | 0.5993 | 0.9883 | 0.7461 | 0.7353 |
| LightGBM | 0.39 | 0.7570 | 0.6567 | 0.6382 | 0.9181 | 0.7530 | 0.7409 |

### CatBoost confusion matrix

| Actual outcome | Predicted joined | Predicted not joined |
| --- | ---: | ---: |
| Joined | 169 | 2 |
| Not joined | 103 | 26 |

At the 0.32 threshold, 272 of 300 cases were classified as joined. High recall comes with 103 false positives. The model's Brier score was 0.2112.

## Outreach policy

A score is the enrolment probability multiplied by 100 and rounded to a whole number. The pre-existing 75 and 45 cutoffs implement a business assumption: a personal call consumes the most staff time, a fee-details message is cheaper, and lower-scoring enquiries can be revisited after three days. The cutoffs were held fixed. Their validation results supported retaining them. The test labels were never used to optimise the policy.

| Rounded score | Next action | Validation joined / cases | Validation rate | Test joined / cases | Test rate |
| --- | --- | ---: | ---: | ---: | ---: |
| 75-100 | Call today | 43 / 51 | 84.3% | 48 / 59 | 81.4% |
| 45-74 | Send fee details | 100 / 166 | 60.2% | 101 / 169 | 59.8% |
| 0-44 | Follow up in 3 days | 29 / 83 | 34.9% | 22 / 72 | 30.6% |

The highest band covered 17% of validation enquiries. Actual daily call capacity and the causal benefit of each action are unknown. A pilot should track staff effort, contact rates and incremental enrolment. The 0.32 classification cutoff is separate from these operational cutoffs.

### Calibration on the test set

| Probability band | Cases | Mean prediction | Observed enrolment |
| --- | ---: | ---: | ---: |
| 0–20% | 6 | 16.4% | 0.0% |
| 20–40% | 50 | 31.2% | 30.0% |
| 40–60% | 97 | 51.8% | 54.6% |
| 60–80% | 110 | 69.5% | 64.5% |
| 80–100% | 37 | 84.8% | 86.5% |

## Twenty individual evaluation cases

These are the first 20 held-out IDs in ascending ID order, selected independently of scores and labels. Expected outcome is the recorded synthetic label. Predicted class uses the unrounded probability and the 0.32 cutoff. The three reasons are actual signed CatBoost TreeSHAP explanations from the 1,400-row evaluation fit. Reconstruct this audit with `python -m leadscore.review_cases`. The script checks the saved confusion matrix and average precision before emitting cases. It leaves the serving artifact untouched.

| ID and inputs (course, source, location, response minutes, completed follow-ups) | Expected | Score | Predicted | Three reasons | Next action |
| --- | --- | ---: | --- | --- | --- |
| ENQ-00011 / NEET, Instagram, Thane, 48 min, 1 follow-up | Joined | 44 | Joined | Source (Instagram) lowers the estimate. The follow-up count (1) lowers the estimate. Course (NEET) raises the estimate. | Follow up in 3 days |
| ENQ-00015 / NEET, Referral, Navi Mumbai, 25 min, 2 follow-ups | Joined | 83 | Joined | Source (Referral) raises the estimate. A 25-minute response raises the estimate. Course (NEET) raises the estimate. | Call today |
| ENQ-00016 / JEE, Referral, Navi Mumbai, 22 min, 2 follow-ups | Joined | 79 | Joined | Source (Referral) raises the estimate. A 22-minute response raises the estimate. The follow-up count (2) raises the estimate. | Call today |
| ENQ-00021 / MHT-CET, Website, Thane, 39 min, 0 follow-ups | Not joined | 55 | Joined | The follow-up count (0) lowers the estimate. Location (Thane) raises the estimate. Source (Website) raises the estimate. | Send fee details |
| ENQ-00023 / CUET, Instagram, Mumbai, 85 min, 6 follow-ups | Not joined | 43 | Joined | A 85-minute response lowers the estimate. The follow-up count (6) raises the estimate. Source (Instagram) lowers the estimate. | Follow up in 3 days |
| ENQ-00029 / JEE, Referral, Mumbai, 89 min, 1 follow-up | Joined | 45 | Joined | A 89-minute response lowers the estimate. Source (Referral) raises the estimate. The follow-up count (1) lowers the estimate. | Send fee details |
| ENQ-00036 / JEE, Google Ads, Mumbai, 198 min, 0 follow-ups | Not joined | 20 | Not joined | A 198-minute response lowers the estimate. The follow-up count (0) lowers the estimate. Source (Google Ads) lowers the estimate. | Follow up in 3 days |
| ENQ-00043 / MHT-CET, Website, Thane, 207 min, 2 follow-ups | Not joined | 51 | Joined | A 207-minute response lowers the estimate. The follow-up count (2) raises the estimate. Location (Thane) raises the estimate. | Send fee details |
| ENQ-00046 / MHT-CET, Instagram, Thane, 18 min, 1 follow-up | Joined | 51 | Joined | Source (Instagram) lowers the estimate. The follow-up count (1) lowers the estimate. A 18-minute response raises the estimate. | Send fee details |
| ENQ-00051 / JEE, Education Fair, Other, 70 min, 1 follow-up | Not joined | 23 | Not joined | The follow-up count (1) lowers the estimate. Location (Other) lowers the estimate. A 70-minute response lowers the estimate. | Follow up in 3 days |
| ENQ-00057 / NEET, Education Fair, Thane, 62 min, 5 follow-ups | Joined | 61 | Joined | A 62-minute response lowers the estimate. Course (NEET) raises the estimate. The follow-up count (5) raises the estimate. | Send fee details |
| ENQ-00060 / JEE, Instagram, Dombivli, 205 min, 5 follow-ups | Not joined | 29 | Not joined | A 205-minute response lowers the estimate. Source (Instagram) lowers the estimate. The follow-up count (5) raises the estimate. | Follow up in 3 days |
| ENQ-00071 / JEE, Google Ads, Mumbai, 32 min, 2 follow-ups | Not joined | 60 | Joined | Source (Google Ads) lowers the estimate. A 32-minute response raises the estimate. The follow-up count (2) raises the estimate. | Send fee details |
| ENQ-00076 / NEET, Referral, Mumbai, 84 min, 4 follow-ups | Joined | 70 | Joined | A 84-minute response lowers the estimate. Source (Referral) raises the estimate. The follow-up count (4) raises the estimate. | Send fee details |
| ENQ-00081 / MHT-CET, Walk-in, Mumbai, 76 min, 2 follow-ups | Joined | 66 | Joined | A 76-minute response lowers the estimate. Source (Walk-in) raises the estimate. The follow-up count (2) raises the estimate. | Send fee details |
| ENQ-00093 / NEET, Referral, Dombivli, 33 min, 4 follow-ups | Joined | 84 | Joined | Source (Referral) raises the estimate. The follow-up count (4) raises the estimate. A 33-minute response raises the estimate. | Call today |
| ENQ-00107 / NEET, Website, Kalyan, 45 min, 1 follow-up | Joined | 55 | Joined | The follow-up count (1) lowers the estimate. Course (NEET) raises the estimate. Source (Website) raises the estimate. | Send fee details |
| ENQ-00112 / JEE, Referral, Dombivli, 39 min, 6 follow-ups | Joined | 66 | Joined | Source (Referral) raises the estimate. The follow-up count (6) lowers the estimate. A 39-minute response raises the estimate. | Send fee details |
| ENQ-00114 / Foundation, Website, Mumbai, 41 min, 2 follow-ups | Not joined | 60 | Joined | Course (Foundation) lowers the estimate. The follow-up count (2) raises the estimate. Source (Website) raises the estimate. | Send fee details |
| ENQ-00119 / NEET, Instagram, Mumbai, 20 min, 0 follow-ups | Not joined | 52 | Joined | The follow-up count (0) lowers the estimate. A 20-minute response raises the estimate. Source (Instagram) lowers the estimate. | Send fee details |

## Runtime, costs and functional checks

All 33 existing automated tests passed in a fresh installation. They check the scoring API, missing and invalid inputs, unexpected fields, direction and ranking of SHAP explanations, action boundaries, saved enquiries and workflow status. A test independently reproduces the full-data CatBoost fit and checks its leaf values and probabilities. This functional pass rate is separate from classification accuracy.

After ten warm-ups, 200 sequential requests through the in-process FastAPI client averaged 12.99 ms. Median latency was 12.81 ms and p95 was 15.89 ms. These times include validation, prediction, explanation and serialisation. External AI API charges are **$0**. With an illustrative active-compute rate of USD 0.05/hour, 100 requests cost **USD 0.0000180** in active time (100 times mean seconds times hourly rate / 3,600). Network transit, cold starts, storage, idle capacity and concurrency affect a hosting bill.

## Transition to institute data

A synthetic ranking cannot establish real-world conversion or outreach impact. Obtain consented historical records, document a prediction time and outcome window, group recurring students and split chronologically by intake. Compare calibration and ranking across courses, sources and locations. Assess whether location should be retained. Calibrate on later validation records, test on a subsequent intake, and monitor drift and workload before changing thresholds.
